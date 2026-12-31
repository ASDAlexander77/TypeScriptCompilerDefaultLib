#include <windows.h>
#include <winhttp.h>
#include <atomic>
#include <mutex>
#include <string>

#include "stop.h"
#include "tslang_export.h"

#pragma comment(lib, "winhttp.lib")

// A completed HTTP exchange: status, headers and body, all read into memory, which lib.generics.ts takes through
// length and copy functions.
struct HttpResponse
{
    bool success = false;
    int errorCode = 0;
    int statusCode = 0;
    std::string headers;   // raw header block, CRLF separated
    std::string body;
};

// lib.generics.ts makes "fetch timed out" of it
static const int TIMED_OUT = -2;

static std::wstring widen(const char *s)
{
    if (s == nullptr || s[0] == '\0')
        return std::wstring();

    int len = MultiByteToWideChar(CP_UTF8, 0, s, -1, nullptr, 0);
    std::wstring result(len > 0 ? len - 1 : 0, L'\0');
    if (len > 0)
        MultiByteToWideChar(CP_UTF8, 0, s, -1, &result[0], len);
    return result;
}

static std::string narrow(const wchar_t *s, DWORD lenChars)
{
    if (s == nullptr || lenChars == 0)
        return std::string();

    int len = WideCharToMultiByte(CP_UTF8, 0, s, (int)lenChars, nullptr, 0, nullptr, nullptr);
    std::string result(len, '\0');
    if (len > 0)
        WideCharToMultiByte(CP_UTF8, 0, s, (int)lenChars, &result[0], len, nullptr, nullptr);
    return result;
}

// A request under way. It blocks, but WinHTTP works asynchronously below it, as in websocket.cpp: WinHTTP's own
// timeouts are for each step, and a server that sends a byte now and then keeps within them for ever. Here each step
// is waited for until the one deadline.
struct HttpExchange
{
    HINTERNET connection = nullptr;
    HINTERNET request = nullptr;

    // one step at a time is under way; WinHTTP's thread ends it
    HANDLE done = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    DWORD error = 0;
    DWORD bytesRead = 0;

    // WinHTTP uses these while a step is under way, past the deadline too: they are not the program's
    std::wstring headers;
    std::string body;
    char buffer[64 * 1024];

    // http_request's, and the request handle's until WinHTTP says that it is closing
    std::atomic<int> references{1};

    HttpExchange() = default;
    HttpExchange(const HttpExchange &) = delete;
    HttpExchange &operator=(const HttpExchange &) = delete;

    ~HttpExchange()
    {
        CloseHandle(done);
    }

    void release()
    {
        if (--references == 0)
            delete this;
    }

    void finish(DWORD code)
    {
        error = code;
        SetEvent(done);
    }

    // The end of the step that `started`, by `deadline` (of GetTickCount64, 0 for none): 0, or the error.
    DWORD wait(BOOL started, ULONGLONG deadline)
    {
        if (!started)
            return GetLastError();

        DWORD left = INFINITE;
        if (deadline != 0)
        {
            ULONGLONG now = GetTickCount64();
            // even when the step has ended already: a body that keeps coming would never be late
            if (now >= deadline)
                return ERROR_WINHTTP_TIMEOUT;
            left = static_cast<DWORD>(deadline - now);
        }

        for (;;)
        {
            // INFINITE is -1, and a timeout an int
            auto step = static_cast<DWORD>(stop_slice(static_cast<int>(left)));
            if (WaitForSingleObject(done, step) == WAIT_OBJECT_0)
                return error;
            // for a stop the library has an error of its own
            if (step == left || stop_pending())
                return ERROR_WINHTTP_TIMEOUT;
            if (left != INFINITE)
                left -= step;
        }
    }
};

static void CALLBACK onStatus(HINTERNET, DWORD_PTR context, DWORD status, LPVOID information, DWORD length)
{
    auto *exchange = reinterpret_cast<HttpExchange *>(context);
    // the connection has no context
    if (exchange == nullptr)
        return;

    switch (status)
    {
    case WINHTTP_CALLBACK_STATUS_SENDREQUEST_COMPLETE:
    case WINHTTP_CALLBACK_STATUS_HEADERS_AVAILABLE:
        exchange->finish(NO_ERROR);
        break;
    case WINHTTP_CALLBACK_STATUS_READ_COMPLETE:
        exchange->bytesRead = length;
        exchange->finish(NO_ERROR);
        break;
    case WINHTTP_CALLBACK_STATUS_REQUEST_ERROR:
        exchange->finish(static_cast<WINHTTP_ASYNC_RESULT *>(information)->dwError);
        break;
    case WINHTTP_CALLBACK_STATUS_HANDLE_CLOSING:
        exchange->release();
        break;
    default:
        break;
    }
}

// One for the process, never closed: a session that has sent a request leaves a handle behind in WinHTTP when it
// is closed, and with one per request a program that kept fetching ran up handles without end. Null, and
// GetLastError, when there is none.
static HINTERNET openSession()
{
    static std::mutex lock;
    static HINTERNET session = nullptr;
    std::lock_guard<std::mutex> guard(lock);
    if (session != nullptr)
        return session;

    HINTERNET opened = WinHttpOpen(L"tslang-fetch/1.0", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME,
                                   WINHTTP_NO_PROXY_BYPASS, WINHTTP_FLAG_ASYNC);
    if (opened == nullptr)
        return nullptr;

    if (WinHttpSetStatusCallback(opened, onStatus, WINHTTP_CALLBACK_FLAG_ALL_COMPLETIONS | WINHTTP_CALLBACK_FLAG_HANDLES,
                                 0) == WINHTTP_INVALID_STATUS_CALLBACK)
    {
        DWORD error = GetLastError();
        WinHttpCloseHandle(opened);
        SetLastError(error);
        return nullptr;
    }

    session = opened;
    return session;
}

// Whether the body that has come is shorter than the answer's Content-Length: when the connection is lost, WinHTTP
// ends the body as if that were all of it.
static bool cutOff(HINTERNET request, const char *method, int status, size_t received)
{
    // these tell the length of a body that does not come
    if (_stricmp(method, "HEAD") == 0 || status == HTTP_STATUS_NO_CONTENT || status == HTTP_STATUS_NOT_MODIFIED)
        return false;

    // in chunks: a length beside them does not count
    DWORD size = 0;
    if (WinHttpQueryHeaders(request, WINHTTP_QUERY_TRANSFER_ENCODING, WINHTTP_HEADER_NAME_BY_INDEX,
                            WINHTTP_NO_OUTPUT_BUFFER, &size, WINHTTP_NO_HEADER_INDEX) ||
        GetLastError() == ERROR_INSUFFICIENT_BUFFER)
        return false;

    ULONGLONG length = 0;
    size = sizeof(length);
    return WinHttpQueryHeaders(request, WINHTTP_QUERY_CONTENT_LENGTH | WINHTTP_QUERY_FLAG_NUMBER64,
                               WINHTTP_HEADER_NAME_BY_INDEX, &length, &size, WINHTTP_NO_HEADER_INDEX) &&
           received < length;
}

// 0, or the error
static DWORD exchangeAll(HttpExchange *exchange, HttpResponse *response, const char *method, const char *url, int timeout)
{
    ULONGLONG deadline = timeout > 0 ? GetTickCount64() + static_cast<ULONGLONG>(timeout) : 0;

    std::wstring address = widen(url);
    URL_COMPONENTS parts{};
    parts.dwStructSize = sizeof(parts);
    // not copied out, but pointed at in `address`
    parts.dwHostNameLength = parts.dwUrlPathLength = parts.dwExtraInfoLength = static_cast<DWORD>(-1);
    if (!WinHttpCrackUrl(address.c_str(), static_cast<DWORD>(address.size()), 0, &parts))
        return GetLastError();

    std::wstring host(parts.lpszHostName, parts.dwHostNameLength);
    std::wstring path = std::wstring(parts.lpszUrlPath, parts.dwUrlPathLength) +
                        std::wstring(parts.lpszExtraInfo, parts.dwExtraInfoLength);
    // the part after a # is the program's, not the server's
    path = path.substr(0, path.find(L'#'));
    if (path.empty() || path[0] != L'/')
        path.insert(0, 1, L'/');

    HINTERNET session = openSession();
    if (session == nullptr)
        return GetLastError();
    exchange->connection = WinHttpConnect(session, host.c_str(), parts.nPort, 0);
    if (exchange->connection == nullptr)
        return GetLastError();
    exchange->request = WinHttpOpenRequest(exchange->connection, widen(method).c_str(), path.c_str(), nullptr,
                                           WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES,
                                           parts.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0);
    if (exchange->request == nullptr)
        return GetLastError();

    // from here on the request calls back
    HINTERNET request = exchange->request;
    auto context = reinterpret_cast<DWORD_PTR>(exchange);
    if (!WinHttpSetOption(request, WINHTTP_OPTION_CONTEXT_VALUE, &context, sizeof(context)))
        return GetLastError();
    exchange->references++;

    // The session would give the cookies of one fetch to the next. The program's own Cookie header is still sent.
    // And WinHTTP keeps connections for the whole process: a request on one the server has closed meanwhile fails
    // with 12030, and to send it again is not safe, as the server may have got it. It has to be off for every
    // request: one without keep-alive still takes a connection that another left.
    DWORD disabled = WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_KEEP_ALIVE;
    if (!WinHttpSetOption(request, WINHTTP_OPTION_DISABLE_FEATURE, &disabled, sizeof(disabled)))
        return GetLastError();

    if (timeout > 0)
    {
        // WinHTTP's own are 30 to 90 seconds, which may be less than the program gives
        DWORD step = static_cast<DWORD>(timeout);
        if (!WinHttpSetTimeouts(request, timeout, timeout, timeout, timeout) ||
            !WinHttpSetOption(request, WINHTTP_OPTION_RECEIVE_RESPONSE_TIMEOUT, &step, sizeof(step)))
            return GetLastError();
    }

    const std::wstring &headers = exchange->headers;
    DWORD size = static_cast<DWORD>(exchange->body.size());
    DWORD error = exchange->wait(
        WinHttpSendRequest(request, headers.empty() ? WINHTTP_NO_ADDITIONAL_HEADERS : headers.c_str(),
                           headers.empty() ? 0 : static_cast<DWORD>(-1),
                           size > 0 ? &exchange->body[0] : WINHTTP_NO_REQUEST_DATA, size, size, context),
        deadline);
    if (error == NO_ERROR)
        error = exchange->wait(WinHttpReceiveResponse(request, nullptr), deadline);
    if (error != NO_ERROR)
        return error;

    DWORD status = 0;
    size = sizeof(status);
    WinHttpQueryHeaders(request, WINHTTP_QUERY_FLAG_NUMBER | WINHTTP_QUERY_STATUS_CODE, WINHTTP_HEADER_NAME_BY_INDEX,
                        &status, &size, WINHTTP_NO_HEADER_INDEX);
    response->statusCode = static_cast<int>(status);

    size = 0;
    WinHttpQueryHeaders(request, WINHTTP_QUERY_RAW_HEADERS_CRLF, WINHTTP_HEADER_NAME_BY_INDEX, WINHTTP_NO_OUTPUT_BUFFER,
                        &size, WINHTTP_NO_HEADER_INDEX);
    if (size > 0)
    {
        std::wstring raw(size / sizeof(wchar_t), L'\0');
        if (WinHttpQueryHeaders(request, WINHTTP_QUERY_RAW_HEADERS_CRLF, WINHTTP_HEADER_NAME_BY_INDEX, &raw[0], &size,
                                WINHTTP_NO_HEADER_INDEX))
            response->headers = narrow(raw.c_str(), size / sizeof(wchar_t));
    }

    // a read of no bytes is the end of the body
    do
    {
        error = exchange->wait(WinHttpReadData(request, exchange->buffer, sizeof(exchange->buffer), nullptr), deadline);
        if (error != NO_ERROR)
            return error;

        response->body.append(exchange->buffer, exchange->bytesRead);
    } while (exchange->bytesRead > 0);

    return cutOff(request, method, response->statusCode, response->body.size()) ? ERROR_WINHTTP_CONNECTION_ERROR
                                                                              : NO_ERROR;
}

// `timeout` is for all of it, in milliseconds; 0 is none, and WinHTTP's own timeouts are left.
extern "C" TSLANG_EXPORT HttpResponse *http_request(const char *method, const char *url, const char *headers,
                                                    const void *body, size_t bodyLength, int timeout)
{
    auto *response = new HttpResponse();
    auto *exchange = new HttpExchange();
    exchange->headers = widen(headers);
    exchange->body.assign(static_cast<const char *>(body), bodyLength);

    DWORD error = exchangeAll(exchange, response, method, url, timeout);
    response->success = error == NO_ERROR;
    response->errorCode = error == ERROR_WINHTTP_TIMEOUT ? TIMED_OUT : static_cast<int>(error);

    // a step still under way ends with it
    if (exchange->request != nullptr)
        WinHttpCloseHandle(exchange->request);
    if (exchange->connection != nullptr)
        WinHttpCloseHandle(exchange->connection);
    exchange->release();

    return response;
}

extern "C" TSLANG_EXPORT bool http_response_success(HttpResponse *r)
{
    return r->success;
}

extern "C" TSLANG_EXPORT int http_response_error_code(HttpResponse *r)
{
    return r->errorCode;
}

extern "C" TSLANG_EXPORT int http_response_status(HttpResponse *r)
{
    return r->statusCode;
}

extern "C" TSLANG_EXPORT size_t http_response_headers_length(HttpResponse *r)
{
    return r->headers.size();
}

extern "C" TSLANG_EXPORT void http_response_headers_copy_to(HttpResponse *r, char *buffer, size_t count)
{
    r->headers.copy(buffer, count);
}

extern "C" TSLANG_EXPORT size_t http_response_body_length(HttpResponse *r)
{
    return r->body.size();
}

extern "C" TSLANG_EXPORT void http_response_body_copy_to(HttpResponse *r, void *buffer, size_t count)
{
    r->body.copy(static_cast<char *>(buffer), count);
}

extern "C" TSLANG_EXPORT void http_response_free(HttpResponse *r)
{
    delete r;
}
