#include <windows.h>
#include <winhttp.h>
#include <climits>
#include <string>

#include "websocket.h"

#pragma comment(lib, "winhttp.lib")

// The WebSocket client on WinHTTP, which does the framing, the masking and the answers to pings.
// Synchronous: receive blocks until a message or the end of the connection.
struct WebSocketClient : WebSocketState
{
    HINTERNET session = nullptr;
    HINTERNET connection = nullptr;
    HINTERNET socket = nullptr;

    void disconnect()
    {
        for (HINTERNET *handle : {&socket, &connection, &session})
        {
            if (*handle != nullptr)
                WinHttpCloseHandle(*handle);
            *handle = nullptr;
        }
    }

    int fail(DWORD code)
    {
        error = static_cast<int>(code);
        disconnect();
        return WS_FAILED;
    }
};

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

// 0, or the error
static DWORD upgrade(WebSocketClient *ws, HINTERNET request, const std::wstring &headers)
{
    // a WebSocket handshake follows no redirect, as in a browser
    DWORD disabled = WINHTTP_DISABLE_REDIRECTS;
    if (!WinHttpSetOption(request, WINHTTP_OPTION_DISABLE_FEATURE, &disabled, sizeof(disabled)) ||
        !WinHttpSetOption(request, WINHTTP_OPTION_UPGRADE_TO_WEB_SOCKET, nullptr, 0) ||
        !WinHttpSendRequest(request, headers.empty() ? WINHTTP_NO_ADDITIONAL_HEADERS : headers.c_str(),
                            headers.empty() ? 0 : static_cast<DWORD>(-1), WINHTTP_NO_REQUEST_DATA, 0, 0, 0) ||
        !WinHttpReceiveResponse(request, nullptr))
    {
        return GetLastError();
    }

    DWORD status = 0;
    DWORD size = sizeof(status);
    WinHttpQueryHeaders(request, WINHTTP_QUERY_FLAG_NUMBER | WINHTTP_QUERY_STATUS_CODE, WINHTTP_HEADER_NAME_BY_INDEX,
                        &status, &size, WINHTTP_NO_HEADER_INDEX);
    ws->status = static_cast<int>(status);
    if (status != HTTP_STATUS_SWITCH_PROTOCOLS)
        return ERROR_WINHTTP_INVALID_SERVER_RESPONSE;

    wchar_t protocol[256]{};
    size = sizeof(protocol) - sizeof(wchar_t);
    if (WinHttpQueryHeaders(request, WINHTTP_QUERY_CUSTOM, L"Sec-WebSocket-Protocol", protocol, &size,
                            WINHTTP_NO_HEADER_INDEX))
        ws->texts[WS_PROTOCOL] = narrow(protocol);

    ws->socket = WinHttpWebSocketCompleteUpgrade(request, 0);
    if (ws->socket == nullptr)
        return GetLastError();

    // a message may be any time away: without this a receive gives up when the request's timeout has passed
    DWORD forever = 0;
    WinHttpSetOption(ws->socket, WINHTTP_OPTION_RECEIVE_TIMEOUT, &forever, sizeof(forever));
    return 0;
}

// `url` is ws: or wss: (lib.generics.ts has checked); `headers` are whole lines, each with its CRLF
extern "C" TSLANG_EXPORT WebSocketState *tslang_ws_connect(const char *url, const char *headers)
{
    auto *ws = new WebSocketClient();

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

    ws->session = WinHttpOpen(L"tslang-websocket/1.0", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_NO_PROXY_NAME,
                              WINHTTP_NO_PROXY_BYPASS, 0);
    if (ws->session != nullptr)
        ws->connection = WinHttpConnect(ws->session, host.c_str(), parts.nPort, 0);

    HINTERNET request = nullptr;
    if (ws->connection != nullptr)
        request = WinHttpOpenRequest(ws->connection, L"GET", path.c_str(), nullptr, WINHTTP_NO_REFERER,
                                     WINHTTP_DEFAULT_ACCEPT_TYPES,
                                     parts.nScheme == INTERNET_SCHEME_HTTPS ? WINHTTP_FLAG_SECURE : 0);
    if (request == nullptr)
    {
        ws->fail(GetLastError());
        return ws;
    }

    DWORD error = upgrade(ws, request, widen(headers));
    // the WebSocket has a handle of its own
    WinHttpCloseHandle(request);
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

// a WebSocketReceived; the message is then texts[WS_MESSAGE]
extern "C" TSLANG_EXPORT int tslang_ws_receive(WebSocketState *state)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    std::string &message = ws->texts[WS_MESSAGE];
    message.clear();

    char buffer[16 * 1024];
    while (true)
    {
        DWORD count = 0;
        WINHTTP_WEB_SOCKET_BUFFER_TYPE type{};
        DWORD error = WinHttpWebSocketReceive(ws->socket, buffer, sizeof(buffer), &count, &type);
        if (error != NO_ERROR)
            return ws->fail(error);

        if (type == WINHTTP_WEB_SOCKET_CLOSE_BUFFER_TYPE)
        {
            readCloseStatus(ws);
            // answers with the same code; 1005 stands for none and is not sent
            WinHttpWebSocketClose(ws->socket, static_cast<USHORT>(ws->closeCode), nullptr, 0);
            ws->disconnect();
            return WS_CLOSED;
        }

        // a length is an int in lib.generics.ts
        if (message.size() + count > INT_MAX)
            return ws->fail(ERROR_FILE_TOO_LARGE);

        message.append(buffer, count);
        if (type == WINHTTP_WEB_SOCKET_UTF8_MESSAGE_BUFFER_TYPE)
        {
            if (!message.empty() && MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, message.data(),
                                                        static_cast<int>(message.size()), nullptr, 0) == 0)
            {
                WinHttpWebSocketShutdown(ws->socket, WINHTTP_WEB_SOCKET_INVALID_PAYLOAD_CLOSE_STATUS, nullptr, 0);
                return ws->fail(ERROR_NO_UNICODE_TRANSLATION);
            }

            return WS_TEXT;
        }

        if (type == WINHTTP_WEB_SOCKET_BINARY_MESSAGE_BUFFER_TYPE)
            return WS_BINARY;
    }
}

// Sends the close frame and waits for the server's, dropping the messages before it. WinHTTP waits 10
// seconds at most. The connection is gone afterwards, whatever the server did.
extern "C" TSLANG_EXPORT void tslang_ws_close(WebSocketState *state, int code, const char *reason, int reasonLength)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    if (WinHttpWebSocketClose(ws->socket, static_cast<USHORT>(code),
                              reasonLength > 0 ? const_cast<char *>(reason) : nullptr,
                              static_cast<DWORD>(reasonLength)) == NO_ERROR)
        readCloseStatus(ws);
    ws->disconnect();
}

extern "C" TSLANG_EXPORT void tslang_ws_free(WebSocketState *state)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    ws->disconnect();
    delete ws;
}
