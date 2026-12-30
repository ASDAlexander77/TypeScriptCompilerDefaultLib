#ifndef TSLANG_WRAPPERS_WEBSOCKET_H
#define TSLANG_WRAPPERS_WEBSOCKET_H

#include <cstddef>
#include <string>

#include "tslang_export.h"

// What every platform's WebSocket client keeps, and the tslang_ws_* functions that only read it. Each of
// websocket.cpp (Windows, WinHTTP), websocket_linux.cpp (libcurl) and http_stub.cpp (none) includes this
// once and defines the rest: tslang_ws_connect, _send, _receive, _close and _free.
struct WebSocketState
{
    // 0, or why the last call failed: the platform's own code, as http_response_error_code
    int error = 0;
    // what the server answered the handshake with, 101 when it agreed; 0 when it never answered
    int status = 0;
    // 1006, the connection was lost, until a close frame says otherwise
    int closeCode = 1006;
    // a WebSocketFailure: what `error` cannot say the same way on every platform
    int failure = 0;
    // a longer message is not taken; a length is an int in lib.generics.ts
    size_t maxMessage = 0;
    std::string texts[3];
};

// the texts, by the numbers lib.generics.ts asks for them with
enum WebSocketText
{
    WS_MESSAGE = 0,
    WS_PROTOCOL = 1,
    WS_CLOSE_REASON = 2
};

// what tslang_ws_receive answers
enum WebSocketReceived
{
    WS_FAILED = -1,
    WS_CLOSED = 0,
    WS_TEXT = 1,
    WS_BINARY = 2,
    // the time is up, and the connection as it was
    WS_NOT_YET = 3
};

enum WebSocketFailure
{
    WS_OTHER = 0,
    // connect ran out of time
    WS_TIMED_OUT = 1,
    // a message longer than maxMessage
    WS_TOO_BIG = 2
};

extern "C" TSLANG_EXPORT int tslang_ws_error(WebSocketState *ws)
{
    return ws->error;
}

extern "C" TSLANG_EXPORT int tslang_ws_failure(WebSocketState *ws)
{
    return ws->failure;
}

extern "C" TSLANG_EXPORT int tslang_ws_status(WebSocketState *ws)
{
    return ws->status;
}

extern "C" TSLANG_EXPORT int tslang_ws_close_code(WebSocketState *ws)
{
    return ws->closeCode;
}

extern "C" TSLANG_EXPORT int tslang_ws_text_length(WebSocketState *ws, int which)
{
    return static_cast<int>(ws->texts[which].size());
}

extern "C" TSLANG_EXPORT void tslang_ws_text_copy_to(WebSocketState *ws, int which, void *buffer, int count)
{
    ws->texts[which].copy(static_cast<char *>(buffer), static_cast<size_t>(count));
}

#endif
