#include <windows.h>
#include <winhttp.h>
#include <atomic>
#include <climits>
#include <mutex>
#include <string>

#include "stop.h"
#include "websocket.h"

#pragma comment(lib, "winhttp.lib")

// The WebSocket client on WinHTTP, which does the framing, the masking and the answers to pings.
// It blocks, but WinHTTP works asynchronously below it: each call starts an operation and waits for its
// end. A synchronous WebSocket takes no receive timeout (WINHTTP_OPTION_RECEIVE_TIMEOUT is refused), and here
// a receive that runs out of time just stays under way, for the next call to wait for.

// One kind of operation, of which one at a time is under way. WinHTTP's thread ends it.
struct Operation
{
    HANDLE done = CreateEventW(nullptr, FALSE, FALSE, nullptr);
    DWORD error = 0;
    WINHTTP_WEB_SOCKET_STATUS result{};

    Operation() = default;
    Operation(const Operation &) = delete;
    Operation &operator=(const Operation &) = delete;

    ~Operation()
    {
        CloseHandle(done);
    }

    void finish(DWORD code)
    {
        error = code;
        SetEvent(done);
    }

    // false: the time is up and the operation is still under way
    bool wait(DWORD milliseconds)
    {
        return WaitForSingleObject(done, milliseconds) == WAIT_OBJECT_0;
    }
};

struct WebSocketClient : WebSocketState
{
    HINTERNET connection = nullptr;
    HINTERNET request = nullptr;
    HINTERNET socket = nullptr;

    // sending the handshake, then receiving its answer
    Operation handshake;
    Operation sending;
    // the shutdown, which is our close frame
    Operation closing;
    Operation receiving;
    bool receivePending = false;
    char buffer[16 * 1024];
    // texts[WS_MESSAGE] is the beginning of a message whose rest has not come
    bool partial = false;
    // WinHTTP reads it while the request is under way
    std::wstring headers;
    // and this while our close frame is
    std::string ownReason;

    // The program's one, and one for each handle that calls back: WinHTTP may still write to `buffer` and
    // the operations until it says that the handle is closing, which is after WinHttpCloseHandle returns.
    std::atomic<int> references{1};

    void release()
    {
        if (--references == 0)
            delete this;
    }

    void disconnect()
    {
        for (HINTERNET *handle : {&socket, &request, &connection})
        {
            if (*handle != nullptr)
                WinHttpCloseHandle(*handle);
            *handle = nullptr;
        }
    }

    int fail(DWORD code)
    {
        error = static_cast<int>(code);
        if (code == ERROR_WINHTTP_TIMEOUT)
            failure = WS_TIMED_OUT;
        disconnect();
        return WS_FAILED;
    }

    // 0, or the error
    DWORD startReceive()
    {
        DWORD code = WinHttpWebSocketReceive(socket, buffer, sizeof(buffer), nullptr, nullptr);
        receivePending = code == NO_ERROR;
        return code;
    }

    // our close frame, sent; true when it went out in time
    bool shutdown(int code, const char *reason, int length, DWORD milliseconds)
    {
        DWORD result = WinHttpWebSocketShutdown(socket, static_cast<USHORT>(code),
                                                length > 0 ? const_cast<char *>(reason) : nullptr,
                                                static_cast<DWORD>(length));
        return result == NO_ERROR && closing.wait(milliseconds) && closing.error == NO_ERROR;
    }
};

// what is left until `deadline` (of GetTickCount64), for a wait; no deadline is 0
static DWORD left(ULONGLONG deadline)
{
    if (deadline == 0)
        return INFINITE;

    ULONGLONG now = GetTickCount64();
    return now >= deadline ? 0 : static_cast<DWORD>(deadline - now);
}

// Operation::wait until `deadline`, or a stop: then false too
static bool waitOrStop(Operation &operation, ULONGLONG deadline)
{
    for (;;)
    {
        // INFINITE is -1, and a timeout an int
        auto rest = left(deadline);
        auto step = static_cast<DWORD>(stop_slice(static_cast<int>(rest)));
        if (operation.wait(step))
            return true;
        if (step == rest || stop_pending())
            return false;
    }
}

static void CALLBACK onStatus(HINTERNET handle, DWORD_PTR context, DWORD status, LPVOID information, DWORD)
{
    auto *ws = reinterpret_cast<WebSocketClient *>(context);
    // the connection has no context
    if (ws == nullptr)
        return;

    switch (status)
    {
    case WINHTTP_CALLBACK_STATUS_SENDREQUEST_COMPLETE:
    case WINHTTP_CALLBACK_STATUS_HEADERS_AVAILABLE:
        ws->handshake.finish(NO_ERROR);
        break;
    case WINHTTP_CALLBACK_STATUS_WRITE_COMPLETE:
        ws->sending.finish(NO_ERROR);
        break;
    case WINHTTP_CALLBACK_STATUS_READ_COMPLETE:
        ws->receiving.result = *static_cast<WINHTTP_WEB_SOCKET_STATUS *>(information);
        ws->receiving.finish(NO_ERROR);
        break;
    case WINHTTP_CALLBACK_STATUS_SHUTDOWN_COMPLETE:
        ws->closing.finish(NO_ERROR);
        break;
    case WINHTTP_CALLBACK_STATUS_REQUEST_ERROR:
    {
        DWORD type = 0;
        DWORD size = sizeof(type);
        WinHttpQueryOption(handle, WINHTTP_OPTION_HANDLE_TYPE, &type, &size);
        if (type != WINHTTP_HANDLE_TYPE_WEBSOCKET)
        {
            ws->handshake.finish(static_cast<WINHTTP_ASYNC_RESULT *>(information)->dwError);
            break;
        }

        auto *failed = static_cast<WINHTTP_WEB_SOCKET_ASYNC_RESULT *>(information);
        Operation &operation = failed->Operation == WINHTTP_WEB_SOCKET_SEND_OPERATION      ? ws->sending
                               : failed->Operation == WINHTTP_WEB_SOCKET_RECEIVE_OPERATION ? ws->receiving
                                                                                          : ws->closing;
        operation.finish(failed->AsyncResult.dwError);
        break;
    }
    case WINHTTP_CALLBACK_STATUS_HANDLE_CLOSING:
        ws->release();
        break;
    default:
        break;
    }
}

static std::wstring widen(const char *s)
{
    int len = MultiByteToWideChar(CP_UTF8, 0, s, -1, nullptr, 0);
    if (len <= 1)
        return std::wstring();

    std::wstring result(static_cast<size_t>(len), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s, -1, &result[0], len);
    result.pop_back();
    return result;
}

static std::string narrow(const std::wstring &s)
{
    int len = WideCharToMultiByte(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), nullptr, 0, nullptr, nullptr);
    std::string result(static_cast<size_t>(len), '\0');
    if (len > 0)
        WideCharToMultiByte(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), &result[0], len, nullptr, nullptr);
    return result;
}

// One for the process, never closed: each session that is opened and closed leaves a handle or so behind in
// WinHTTP. Null, and GetLastError, when there is none.
static HINTERNET openSession()
{
    static std::mutex lock;
    static HINTERNET session = nullptr;
    std::lock_guard<std::mutex> guard(lock);
    if (session != nullptr)
        return session;

    HINTERNET opened = WinHttpOpen(L"tslang-websocket/1.0", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME,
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

// 0, or the error
static DWORD upgrade(WebSocketClient *ws, ULONGLONG deadline)
{
    // from here on the request calls back
    auto context = reinterpret_cast<DWORD_PTR>(ws);
    if (!WinHttpSetOption(ws->request, WINHTTP_OPTION_CONTEXT_VALUE, &context, sizeof(context)))
        return GetLastError();
    ws->references++;

    // a WebSocket handshake follows no redirect, as in a browser
    DWORD disabled = WINHTTP_DISABLE_REDIRECTS;
    if (!WinHttpSetOption(ws->request, WINHTTP_OPTION_DISABLE_FEATURE, &disabled, sizeof(disabled)) ||
        !WinHttpSetOption(ws->request, WINHTTP_OPTION_UPGRADE_TO_WEB_SOCKET, nullptr, 0) ||
        !WinHttpSendRequest(ws->request,
                            ws->headers.empty() ? WINHTTP_NO_ADDITIONAL_HEADERS : ws->headers.c_str(),
                            ws->headers.empty() ? 0 : static_cast<DWORD>(-1), WINHTTP_NO_REQUEST_DATA, 0, 0, context))
        return GetLastError();

    if (!waitOrStop(ws->handshake, deadline))
        return ERROR_WINHTTP_TIMEOUT;
    if (ws->handshake.error != NO_ERROR)
        return ws->handshake.error;

    if (!WinHttpReceiveResponse(ws->request, nullptr))
        return GetLastError();
    if (!waitOrStop(ws->handshake, deadline))
        return ERROR_WINHTTP_TIMEOUT;
    if (ws->handshake.error != NO_ERROR)
        return ws->handshake.error;

    DWORD status = 0;
    DWORD size = sizeof(status);
    WinHttpQueryHeaders(ws->request, WINHTTP_QUERY_FLAG_NUMBER | WINHTTP_QUERY_STATUS_CODE,
                        WINHTTP_HEADER_NAME_BY_INDEX, &status, &size, WINHTTP_NO_HEADER_INDEX);
    ws->status = static_cast<int>(status);
    if (status != HTTP_STATUS_SWITCH_PROTOCOLS)
        return ERROR_WINHTTP_INVALID_SERVER_RESPONSE;

    wchar_t protocol[256]{};
    size = sizeof(protocol) - sizeof(wchar_t);
    if (WinHttpQueryHeaders(ws->request, WINHTTP_QUERY_CUSTOM, L"Sec-WebSocket-Protocol", protocol, &size,
                            WINHTTP_NO_HEADER_INDEX))
        ws->texts[WS_PROTOCOL] = narrow(protocol);

    ws->references++;
    ws->socket = WinHttpWebSocketCompleteUpgrade(ws->request, context);
    if (ws->socket == nullptr)
    {
        ws->references--;
        return GetLastError();
    }

    // the WebSocket has a handle of its own
    WinHttpCloseHandle(ws->request);
    ws->request = nullptr;
    ws->startReceive();
    return 0;
}

// `url` is ws: or wss: (lib.generics.ts has checked); `headers` are whole lines, each with its CRLF.
// `timeout` is for all of it, in milliseconds; 0 is none, and WinHTTP's own timeouts are left.
extern "C" TSLANG_EXPORT WebSocketState *tslang_ws_connect(const char *url, const char *headers, int timeout,
                                                           int maxMessage)
{
    auto *ws = new WebSocketClient();
    ws->maxMessage = static_cast<size_t>(maxMessage);
    ws->headers = widen(headers);
    ULONGLONG deadline = timeout > 0 ? GetTickCount64() + static_cast<ULONGLONG>(timeout) : 0;

    // WinHTTP knows these schemes by the names of HTTP's: ws -> http, wss -> https
    std::wstring address = L"http" + widen(url).substr(2);
    URL_COMPONENTS parts{};
    parts.dwStructSize = sizeof(parts);
    // not copied out, but pointed at in `address`
    parts.dwHostNameLength = parts.dwUrlPathLength = parts.dwExtraInfoLength = static_cast<DWORD>(-1);
    if (!WinHttpCrackUrl(address.c_str(), static_cast<DWORD>(address.size()), 0, &parts))
    {
        ws->fail(GetLastError());
        return ws;
    }

    std::wstring host(parts.lpszHostName, parts.dwHostNameLength);
    std::wstring path = std::wstring(parts.lpszUrlPath, parts.dwUrlPathLength) +
                        std::wstring(parts.lpszExtraInfo, parts.dwExtraInfoLength);
    path = path.substr(0, path.find(L'#'));
    if (path.empty() || path[0] != L'/')
        path.insert(0, 1, L'/');

    HINTERNET session = openSession();
    if (session != nullptr)
        ws->connection = WinHttpConnect(session, host.c_str(), parts.nPort, 0);
    if (ws->connection != nullptr)
        ws->request = WinHttpOpenRequest(ws->connection, L"GET", path.c_str(), nullptr, WINHTTP_NO_REFERER,
                                         WINHTTP_DEFAULT_ACCEPT_TYPES,
                                         parts.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0);

    DWORD error = ws->request != nullptr ? upgrade(ws, deadline) : GetLastError();
    if (error != 0)
        ws->fail(error);

    return ws;
}

// 0, or -1 and the connection is gone
extern "C" TSLANG_EXPORT int tslang_ws_send(WebSocketState *state, const void *bytes, int count, int binary)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    DWORD error = WinHttpWebSocketSend(
        ws->socket, binary ? WINHTTP_WEB_SOCKET_BINARY_MESSAGE_BUFFER_TYPE : WINHTTP_WEB_SOCKET_UTF8_MESSAGE_BUFFER_TYPE,
        count > 0 ? const_cast<void *>(bytes) : nullptr, static_cast<DWORD>(count));
    if (error == NO_ERROR)
    {
        // `bytes` are the program's: WinHTTP must be done with them
        ws->sending.wait(INFINITE);
        error = ws->sending.error;
    }

    return error == NO_ERROR ? 0 : ws->fail(error);
}

static void readCloseStatus(WebSocketClient *ws)
{
    USHORT code = 0;
    char reason[WINHTTP_WEB_SOCKET_MAX_CLOSE_REASON_LENGTH];
    DWORD length = 0;
    if (WinHttpWebSocketQueryCloseStatus(ws->socket, &code, reason, sizeof(reason), &length) == NO_ERROR)
    {
        ws->closeCode = code;
        ws->texts[WS_CLOSE_REASON].assign(reason, length);
    }
}

// After our close frame: waits for the server's and drops the messages before it, until `deadline`.
static void awaitClose(WebSocketClient *ws, ULONGLONG deadline)
{
    while (ws->receivePending || ws->startReceive() == NO_ERROR)
    {
        // also when messages keep coming
        DWORD remaining = left(deadline);
        if (remaining == 0 || !ws->receiving.wait(remaining))
            return;
        ws->receivePending = false;
        if (ws->receiving.error != NO_ERROR)
            return;
        if (ws->receiving.result.eBufferType == WINHTTP_WEB_SOCKET_CLOSE_BUFFER_TYPE)
        {
            readCloseStatus(ws);
            return;
        }
    }
}

// The server sent what is not taken: tells it so, and the connection is gone. Closed at once, the connection was
// reset now and then before the server had read why.
static int refuse(WebSocketClient *ws, USHORT code, DWORD error)
{
    ULONGLONG deadline = GetTickCount64() + 2000;
    if (ws->shutdown(code, nullptr, 0, left(deadline)))
        awaitClose(ws, deadline);
    // it was not the server that ended it
    ws->closeCode = 1006;
    ws->texts[WS_CLOSE_REASON].clear();
    return ws->fail(error);
}

// A WebSocketReceived; the message is then texts[WS_MESSAGE]. `timeout` is in milliseconds, -1 for none; what
// has come of a message when it is up is kept for the next call.
extern "C" TSLANG_EXPORT int tslang_ws_receive(WebSocketState *state, int timeout)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    ULONGLONG deadline = timeout >= 0 ? GetTickCount64() + static_cast<ULONGLONG>(timeout) : 0;
    std::string &message = ws->texts[WS_MESSAGE];
    if (!ws->partial)
        message.clear();
    ws->partial = true;

    while (true)
    {
        if (!ws->receivePending)
        {
            DWORD error = ws->startReceive();
            if (error != NO_ERROR)
                return ws->fail(error);
        }

        if (!waitOrStop(ws->receiving, deadline))
            return WS_NOT_YET;

        ws->receivePending = false;
        if (ws->receiving.error != NO_ERROR)
            return ws->fail(ws->receiving.error);

        WINHTTP_WEB_SOCKET_BUFFER_TYPE type = ws->receiving.result.eBufferType;
        if (type == WINHTTP_WEB_SOCKET_CLOSE_BUFFER_TYPE)
        {
            readCloseStatus(ws);
            // answers with the same code; 1005 stands for none and is not sent
            ws->shutdown(ws->closeCode, nullptr, 0, 10000);
            ws->disconnect();
            return WS_CLOSED;
        }

        DWORD count = ws->receiving.result.dwBytesTransferred;
        if (count > ws->maxMessage - message.size())
        {
            ws->failure = WS_TOO_BIG;
            return refuse(ws, WINHTTP_WEB_SOCKET_MESSAGE_TOO_BIG_CLOSE_STATUS, ERROR_FILE_TOO_LARGE);
        }

        message.append(ws->buffer, count);
        // ahead of being asked for, so that a receive with no time to wait finds what has come; an error here
        // comes again when it is asked for
        ws->startReceive();
        if (type == WINHTTP_WEB_SOCKET_UTF8_MESSAGE_BUFFER_TYPE)
        {
            if (!message.empty() && MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, message.data(),
                                                        static_cast<int>(message.size()), nullptr, 0) == 0)
                return refuse(ws, WINHTTP_WEB_SOCKET_INVALID_PAYLOAD_CLOSE_STATUS, ERROR_NO_UNICODE_TRANSLATION);

            ws->partial = false;
            return WS_TEXT;
        }

        if (type == WINHTTP_WEB_SOCKET_BINARY_MESSAGE_BUFFER_TYPE)
        {
            ws->partial = false;
            return WS_BINARY;
        }
    }
}

// Sends the close frame and waits for the server's, dropping the messages before it: 10 seconds at most. The
// connection is gone afterwards, whatever the server did.
extern "C" TSLANG_EXPORT void tslang_ws_close(WebSocketState *state, int code, const char *reason, int reasonLength)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    ULONGLONG deadline = GetTickCount64() + 10000;
    // a copy that outlives a shutdown not done in time: `reason` is the program's
    ws->ownReason.assign(reason, static_cast<size_t>(reasonLength));
    if (ws->shutdown(code, ws->ownReason.data(), reasonLength, left(deadline)))
        awaitClose(ws, deadline);
    ws->disconnect();
}

extern "C" TSLANG_EXPORT void tslang_ws_free(WebSocketState *state)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    ws->disconnect();
    ws->release();
}
