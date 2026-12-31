#include <poll.h>
#include <strings.h>

#include <chrono>
#include <cstdint>
#include <cstring>
#include <random>
#include <string>

#include "curl_linux.h"
#include "websocket.h"

// The WebSocket client on libcurl, which makes the connection: the name lookup, the proxy, TLS and its
// certificates. The protocol on top of it (RFC 6455) is here: libcurl's own, curl_ws_*, came with 7.86 and was
// experimental, off unless built in, before 8.11, and this library also runs where libcurl is older.
// Synchronous: receive blocks until a message or the end of the connection.

using Clock = std::chrono::steady_clock;

enum Opcode : uint8_t
{
    OP_CONTINUATION = 0,
    OP_TEXT = 1,
    OP_BINARY = 2,
    OP_CLOSE = 8,
    OP_PING = 9,
    OP_PONG = 10
};

struct WebSocketClient : WebSocketState
{
    const Curl *lib = nullptr;
    CURL *curl = nullptr;
    curl_socket_t socket = CURL_SOCKET_BAD;
    // what has arrived and is not read yet: input[used..]
    std::string input;
    size_t used = 0;
    // what tslang_ws_receive has of a message, for the call after one that ran out of time: its opcode, once its
    // first frame has begun, and the frame that is being read
    uint8_t kind = OP_CONTINUATION;
    bool inFrame = false;
    bool lastFrame = false;
    uint8_t opcode = OP_CONTINUATION;
    uint64_t frameLeft = 0;
    std::string controlPayload;
    // when reading and writing give up; never, unless `limited`
    bool limited = false;
    // reading gives up for a stop as well
    bool stops = false;
    // the close frame is sent: once only, and nothing after it
    bool closing = false;
    Clock::time_point deadline;

    void disconnect()
    {
        if (curl != nullptr)
            lib->easy_cleanup(curl);
        curl = nullptr;
        input.clear();
        used = 0;
    }

    int fail(int code)
    {
        error = code;
        if (code == CURLE_OPERATION_TIMEDOUT)
            failure = WS_TIMED_OUT;
        disconnect();
        return WS_FAILED;
    }

    void limit(int milliseconds)
    {
        limited = true;
        deadline = Clock::now() + std::chrono::milliseconds(milliseconds);
    }

    bool timeIsUp() const
    {
        return limited && Clock::now() >= deadline;
    }

    // Until the deadline, but a second at most: TLS may wait for the other direction than the one asked for.
    void wait(short events)
    {
        int milliseconds = 1000;
        if (limited)
        {
            // rounded up, or the last millisecond would be spent asking again and again
            auto left = std::chrono::duration_cast<std::chrono::milliseconds>(deadline - Clock::now()).count() + 1;
            milliseconds = left < 0 ? 0 : left < 1000 ? static_cast<int>(left) : 1000;
        }

        pollfd descriptor{socket, events, 0};
        poll(&descriptor, 1, stops ? stop_slice(milliseconds) : milliseconds);
    }

    // CURLE_OK once all is sent
    CURLcode write(const char *data, size_t count)
    {
        while (count > 0)
        {
            size_t sent = 0;
            CURLcode result = lib->easy_send(curl, data, count, &sent);
            if (result == CURLE_AGAIN)
            {
                if (timeIsUp())
                    return CURLE_OPERATION_TIMEDOUT;
                wait(POLLOUT);
                continue;
            }

            if (result != CURLE_OK)
                return result;

            data += sent;
            count -= sent;
        }

        return CURLE_OK;
    }

    // more input: CURLE_OK, or why there is none
    CURLcode read()
    {
        if (used > 0)
        {
            input.erase(0, used);
            used = 0;
        }

        char buffer[16 * 1024];
        while (true)
        {
            size_t count = 0;
            CURLcode result = lib->easy_recv(curl, buffer, sizeof(buffer), &count);
            if (result == CURLE_AGAIN)
            {
                // after asking: what is there already is given even when there is no time to wait
                if (timeIsUp() || (stops && stop_pending()))
                    return CURLE_OPERATION_TIMEDOUT;
                wait(POLLIN);
                continue;
            }

            if (result != CURLE_OK)
                return result;

            // the server ended the connection
            if (count == 0)
                return CURLE_GOT_NOTHING;

            input.append(buffer, count);
            return CURLE_OK;
        }
    }

    // `count` bytes at input[used]
    CURLcode need(size_t count)
    {
        while (input.size() - used < count)
        {
            CURLcode result = read();
            if (result != CURLE_OK)
                return result;
        }

        return CURLE_OK;
    }

    // One frame with the whole of the message, masked with a key of its own (5.3).
    CURLcode sendFrame(uint8_t opcode, const char *data, size_t count)
    {
        std::string frame;
        frame.reserve(count + 14);
        frame.push_back(static_cast<char>(0x80 | opcode));
        if (count < 126)
        {
            frame.push_back(static_cast<char>(0x80 | count));
        }
        else
        {
            int bytes = count < 65536 ? 2 : 8;
            frame.push_back(static_cast<char>(0x80 | (bytes == 2 ? 126 : 127)));
            for (int i = bytes - 1; i >= 0; i--)
                frame.push_back(static_cast<char>(static_cast<uint64_t>(count) >> (8 * i)));
        }

        uint32_t key = std::random_device{}();
        char mask[4];
        memcpy(mask, &key, 4);
        frame.append(mask, 4);
        for (size_t i = 0; i < count; i++)
            frame.push_back(static_cast<char>(data[i] ^ mask[i & 3]));

        return write(frame.data(), frame.size());
    }

    CURLcode sendClose(int code, const char *reason, size_t length)
    {
        closing = true;
        std::string payload;
        // 1005 stands for no code and is not sent
        if (code != 1005)
        {
            payload.push_back(static_cast<char>(code >> 8));
            payload.push_back(static_cast<char>(code));
            payload.append(reason, length);
        }

        return sendFrame(OP_CLOSE, payload.data(), payload.size());
    }

    // The server sent what is not taken: tells it so, and the connection is gone. Not at once: closed with input
    // unread, the connection is reset, maybe before the server has read why.
    int violation(int code)
    {
        if (!closing)
        {
            limit(2 * 1000);
            sendClose(code, "", 0);
            while (!timeIsUp() && read() == CURLE_OK)
                used = input.size();
        }
        return fail(CURLE_WEIRD_SERVER_REPLY);
    }

    void readClose(const std::string &payload)
    {
        closeCode = 1005;
        texts[WS_CLOSE_REASON].clear();
        if (payload.size() >= 2)
        {
            closeCode = static_cast<uint8_t>(payload[0]) << 8 | static_cast<uint8_t>(payload[1]);
            texts[WS_CLOSE_REASON] = payload.substr(2);
        }
    }
};

static bool isUtf8(const std::string &s)
{
    size_t i = 0;
    while (i < s.size())
    {
        auto lead = static_cast<uint8_t>(s[i++]);
        if (lead < 0x80)
            continue;

        int more = lead >= 0xF0 ? 3 : lead >= 0xE0 ? 2 : 1;
        if (lead < 0xC2 || lead > 0xF4)
            return false;

        // the second byte rules out overlong forms, surrogates and what is past U+10FFFF
        uint8_t lower = lead == 0xE0 ? 0xA0 : lead == 0xF0 ? 0x90 : 0x80;
        uint8_t upper = lead == 0xED ? 0x9F : lead == 0xF4 ? 0x8F : 0xBF;
        for (; more > 0; more--)
        {
            if (i == s.size())
                return false;
            auto next = static_cast<uint8_t>(s[i++]);
            if (next < lower || next > upper)
                return false;
            lower = 0x80;
            upper = 0xBF;
        }
    }

    return true;
}

// The handshake's answer is the SHA-1 of the key, in base64: no secret, only a proof that the server speaks
// WebSocket.
static std::string sha1(std::string data)
{
    auto rotate = [](uint32_t x, int n) { return x << n | x >> (32 - n); };
    uint32_t h[5] = {0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0};
    uint64_t bits = static_cast<uint64_t>(data.size()) * 8;
    data.push_back(static_cast<char>(0x80));
    while (data.size() % 64 != 56)
        data.push_back('\0');
    for (int i = 7; i >= 0; i--)
        data.push_back(static_cast<char>(bits >> (8 * i)));

    for (size_t block = 0; block < data.size(); block += 64)
    {
        uint32_t w[80];
        for (int i = 0; i < 16; i++)
        {
            w[i] = 0;
            for (int j = 0; j < 4; j++)
                w[i] = w[i] << 8 | static_cast<uint8_t>(data[block + i * 4 + j]);
        }
        for (int i = 16; i < 80; i++)
            w[i] = rotate(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);

        uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4];
        for (int i = 0; i < 80; i++)
        {
            uint32_t f = i < 20 ? (b & c) | (~b & d) : i < 40 ? b ^ c ^ d : i < 60 ? (b & c) | (b & d) | (c & d) : b ^ c ^ d;
            uint32_t k = i < 20 ? 0x5A827999 : i < 40 ? 0x6ED9EBA1 : i < 60 ? 0x8F1BBCDC : 0xCA62C1D6;
            uint32_t next = rotate(a, 5) + f + e + k + w[i];
            e = d;
            d = c;
            c = rotate(b, 30);
            b = a;
            a = next;
        }
        h[0] += a;
        h[1] += b;
        h[2] += c;
        h[3] += d;
        h[4] += e;
    }

    std::string digest;
    for (uint32_t word : h)
        for (int i = 3; i >= 0; i--)
            digest.push_back(static_cast<char>(word >> (8 * i)));
    return digest;
}

static std::string base64(const std::string &data)
{
    static const char digits[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string result;
    for (size_t i = 0; i < data.size(); i += 3)
    {
        uint32_t group = 0;
        for (size_t j = 0; j < 3; j++)
            group = group << 8 | (i + j < data.size() ? static_cast<uint8_t>(data[i + j]) : 0);
        for (size_t j = 0; j < 4; j++)
            result.push_back(i + j <= data.size() ? digits[group >> (18 - 6 * j) & 63] : '=');
    }

    return result;
}

// the value of a header in the lines of a response, "" when it is not there
static std::string headerValue(const std::string &lines, const char *name)
{
    size_t length = strlen(name);
    for (size_t at = lines.find("\r\n"); at != std::string::npos; at = lines.find("\r\n", at))
    {
        at += 2;
        if (strncasecmp(lines.c_str() + at, name, length) == 0 && lines[at + length] == ':')
        {
            size_t end = lines.find("\r\n", at);
            size_t from = lines.find_first_not_of(" \t", at + length + 1);
            size_t to = lines.find_last_not_of(" \t", end - 1);
            return from < end ? lines.substr(from, to - from + 1) : "";
        }
    }

    return "";
}

static CURLcode handshake(WebSocketClient *ws, const std::string &host, const std::string &path, const char *headers)
{
    std::string nonce;
    std::random_device random;
    for (int i = 0; i < 16; i++)
        nonce.push_back(static_cast<char>(random()));
    std::string key = base64(nonce);

    std::string request = "GET " + path + " HTTP/1.1\r\nHost: " + host +
                          "\r\nUser-Agent: tslang-websocket/1.0\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                          "Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: " +
                          key + "\r\n" + headers + "\r\n";
    CURLcode result = ws->write(request.data(), request.size());
    if (result != CURLE_OK)
        return result;

    size_t end = std::string::npos;
    while ((end = ws->input.find("\r\n\r\n")) == std::string::npos)
    {
        if (ws->input.size() > 256 * 1024)
            return CURLE_WEIRD_SERVER_REPLY;
        result = ws->read();
        if (result != CURLE_OK)
            return result;
    }

    // what follows the headers is the first frames
    std::string response = ws->input.substr(0, end + 2);
    ws->used = end + 4;
    if (response.compare(0, 7, "HTTP/1.") != 0 || response.size() < 12)
        return CURLE_WEIRD_SERVER_REPLY;

    ws->status = atoi(response.c_str() + 9);
    if (ws->status != 101 || strcasecmp(headerValue(response, "Upgrade").c_str(), "websocket") != 0 ||
        headerValue(response, "Sec-WebSocket-Accept") != base64(sha1(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11")))
        return CURLE_WEIRD_SERVER_REPLY;

    ws->texts[WS_PROTOCOL] = headerValue(response, "Sec-WebSocket-Protocol");
    return CURLE_OK;
}

// `url` is ws: or wss: (lib.generics.ts has checked); `headers` are whole lines, each with its CRLF.
// `timeout` is for all of it, in milliseconds; 0 is none, and libcurl's own timeouts are left.
extern "C" TSLANG_EXPORT WebSocketState *tslang_ws_connect(const char *url, const char *headers, int timeout,
                                                           int maxMessage)
{
    auto *ws = new WebSocketClient();
    ws->maxMessage = static_cast<size_t>(maxMessage);
    ws->lib = loadCurl();
    ws->curl = ws->lib != nullptr ? ws->lib->easy_init() : nullptr;
    if (ws->curl == nullptr)
    {
        ws->error = CURLE_FAILED_INIT;
        return ws;
    }

    // scheme://user@host:port/path?query#fragment
    std::string address(url);
    address = address.substr(0, address.find('#'));
    size_t start = address.find("://");
    bool valid = start != std::string::npos;
    for (char c : address)
        valid = valid && static_cast<uint8_t>(c) > ' ' && c != 0x7F;
    if (!valid)
    {
        ws->fail(CURLE_URL_MALFORMAT);
        return ws;
    }

    bool secure = strncasecmp(url, "wss", 3) == 0;
    start += 3;
    size_t pathAt = address.find_first_of("/?", start);
    std::string host = address.substr(start, pathAt == std::string::npos ? pathAt : pathAt - start);
    host = host.substr(host.rfind('@') + 1);
    std::string path = pathAt == std::string::npos ? "/" : address.substr(pathAt);
    if (path[0] == '?')
        path = "/" + path;

    const Curl *lib = ws->lib;
    lib->easy_setopt(ws->curl, CURLOPT_URL, ((secure ? "https://" : "http://") + host + "/").c_str());
    // connects, and leaves what goes over the connection to easy_send and easy_recv
    lib->easy_setopt(ws->curl, CURLOPT_CONNECT_ONLY, 1L);
    // a proxy only passes the bytes on
    lib->easy_setopt(ws->curl, CURLOPT_HTTPPROXYTUNNEL, 1L);
    // or TLS agrees on HTTP/2, where this handshake does not exist
    lib->easy_setopt(ws->curl, CURLOPT_HTTP_VERSION, static_cast<long>(CURL_HTTP_VERSION_1_1));
    if (timeout > 0)
    {
        ws->limit(timeout);
        lib->easy_setopt(ws->curl, CURLOPT_TIMEOUT_MS, static_cast<long>(timeout));
        lib->easy_setopt(ws->curl, CURLOPT_CONNECTTIMEOUT_MS, static_cast<long>(timeout));
        lib->easy_setopt(ws->curl, QUICK_EXIT, 1L);
    }

    endOnStop(lib, ws->curl);
    CURLcode result = lib->easy_perform(ws->curl);
    if (result == CURLE_OK)
        result = lib->easy_getinfo(ws->curl, CURLINFO_ACTIVESOCKET, &ws->socket);
    if (result == CURLE_OK)
    {
        if (timeout <= 0)
            ws->limit(30 * 1000);
        ws->stops = true;
        result = handshake(ws, host, path, headers);
        ws->limited = ws->stops = false;
    }

    if (result != CURLE_OK)
        ws->fail(result);

    return ws;
}

// 0, or -1 and the connection is gone
extern "C" TSLANG_EXPORT int tslang_ws_send(WebSocketState *state, const void *bytes, int count, int binary)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    CURLcode result = ws->sendFrame(binary ? OP_BINARY : OP_TEXT, static_cast<const char *>(bytes), static_cast<size_t>(count));
    return result == CURLE_OK ? 0 : ws->fail(result);
}

// The beginning of a frame, into ws->inFrame and what follows it: CURLE_OK, or why there is none. Nothing is
// taken from the input before all of it is there. A frame that breaks the protocol gives CURLE_WEIRD_SERVER_REPLY.
static CURLcode readHeader(WebSocketClient *ws)
{
    CURLcode result = ws->need(2);
    if (result != CURLE_OK)
        return result;

    auto first = static_cast<uint8_t>(ws->input[ws->used]);
    auto second = static_cast<uint8_t>(ws->input[ws->used + 1]);
    bool last = (first & 0x80) != 0;
    uint8_t opcode = first & 0x0F;
    bool control = opcode >= OP_CLOSE;
    uint64_t length = second & 0x7F;

    // no extension was agreed on, a server does not mask, and a control frame is short and whole
    if ((first & 0x70) != 0 || (second & 0x80) != 0 || (control && (!last || length > 125)) || opcode > OP_PONG ||
        (opcode > OP_BINARY && !control) || (!control && (opcode == OP_CONTINUATION) != (ws->kind != OP_CONTINUATION)))
        return CURLE_WEIRD_SERVER_REPLY;

    size_t more = length == 126 ? 2 : length == 127 ? 8 : 0;
    if (more > 0)
    {
        result = ws->need(2 + more);
        if (result != CURLE_OK)
            return result;
        length = 0;
        for (size_t i = 0; i < more; i++)
            length = length << 8 | static_cast<uint8_t>(ws->input[ws->used + 2 + i]);
    }

    ws->used += 2 + more;
    ws->inFrame = true;
    ws->lastFrame = last;
    ws->opcode = opcode;
    ws->frameLeft = length;
    ws->controlPayload.clear();
    if (!control && opcode != OP_CONTINUATION)
    {
        ws->kind = opcode;
        ws->texts[WS_MESSAGE].clear();
    }

    return CURLE_OK;
}

// A WebSocketReceived, until the deadline of ws->limit when there is one.
static int receive(WebSocketClient *ws)
{
    std::string &message = ws->texts[WS_MESSAGE];
    while (true)
    {
        if (!ws->inFrame)
        {
            CURLcode result = readHeader(ws);
            if (result == CURLE_OPERATION_TIMEDOUT)
                return WS_NOT_YET;
            if (result == CURLE_WEIRD_SERVER_REPLY)
                return ws->violation(1002);
            if (result != CURLE_OK)
                return ws->fail(result);
        }

        bool control = ws->opcode >= OP_CLOSE;
        // before any of it is taken: the frame says how long it is
        if (!control && ws->frameLeft > ws->maxMessage - message.size())
        {
            ws->failure = WS_TOO_BIG;
            return ws->violation(1009);
        }

        // as it arrives: the length is only what the server says
        std::string &payload = control ? ws->controlPayload : message;
        while (ws->frameLeft > 0)
        {
            CURLcode result = ws->need(1);
            if (result == CURLE_OPERATION_TIMEDOUT)
                return WS_NOT_YET;
            if (result != CURLE_OK)
                return ws->fail(result);
            size_t here = ws->input.size() - ws->used;
            if (here > ws->frameLeft)
                here = static_cast<size_t>(ws->frameLeft);
            payload.append(ws->input, ws->used, here);
            ws->used += here;
            ws->frameLeft -= here;
        }

        ws->inFrame = false;
        if (ws->opcode == OP_PING && !ws->closing)
        {
            // whole or not at all: the time that is left is for waiting, not for this
            bool limited = ws->limited;
            ws->limited = false;
            CURLcode result = ws->sendFrame(OP_PONG, payload.data(), payload.size());
            ws->limited = limited;
            if (result != CURLE_OK)
                return ws->fail(result);
        }
        else if (ws->opcode == OP_CLOSE)
        {
            ws->readClose(payload);
            // answers with the same code, but does not wait long for a server that no longer reads
            if (!ws->closing)
            {
                ws->limit(10 * 1000);
                ws->sendClose(ws->closeCode, "", 0);
            }
            ws->disconnect();
            return WS_CLOSED;
        }
        else if (!control && ws->lastFrame)
        {
            uint8_t kind = ws->kind;
            ws->kind = OP_CONTINUATION;
            if (kind == OP_TEXT && !isUtf8(message))
                return ws->violation(1007);
            return kind == OP_TEXT ? WS_TEXT : WS_BINARY;
        }

        // also when frames keep coming that end no message
        if (ws->timeIsUp() && ws->used == ws->input.size())
            return WS_NOT_YET;
    }
}

// A WebSocketReceived; the message is then texts[WS_MESSAGE]. `timeout` is in milliseconds, -1 for none; what
// has come of a message when it is up is kept for the next call.
extern "C" TSLANG_EXPORT int tslang_ws_receive(WebSocketState *state, int timeout)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    if (timeout >= 0)
        ws->limit(timeout);
    ws->stops = true;
    int received = receive(ws);
    ws->limited = ws->stops = false;
    return received;
}

// Sends the close frame and waits for the server's, dropping the messages before it: 10 seconds at most. The
// connection is gone afterwards, whatever the server did.
extern "C" TSLANG_EXPORT void tslang_ws_close(WebSocketState *state, int code, const char *reason, int reasonLength)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    ws->limit(10 * 1000);
    if (ws->sendClose(code, reason, static_cast<size_t>(reasonLength)) == CURLE_OK)
    {
        int received = WS_TEXT;
        while ((received == WS_TEXT || received == WS_BINARY) && !ws->timeIsUp())
            received = receive(ws);
    }

    ws->disconnect();
}

extern "C" TSLANG_EXPORT void tslang_ws_free(WebSocketState *state)
{
    auto *ws = static_cast<WebSocketClient *>(state);
    ws->disconnect();
    delete ws;
}
