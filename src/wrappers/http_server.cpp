// http.Server (src/generics/lib.generics.ts): HTTP/1.1 on the system's sockets, one request for each connection.
//
// The threads of http.Server.run call tslang_http_server_next for a request, run the handler and answer it. One of those
// in next, whichever has `polling`, waits for every connection at once and takes in what comes; the others wait for it to
// find a whole request. So a slow client holds no thread. See docs/http-server.md.
//
// Every program with a server has all of this in it, so it is kept small: views and not copies of the parts of a text,
// and requests and connections by pointer.

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <winsock2.h>
#include <ws2tcpip.h>
#pragma comment(lib, "ws2_32.lib")
#else
#include <cerrno>
#include <fcntl.h>
#include <netdb.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>
#endif

#include <algorithm>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <cstring>
#include <ctime>
#include <memory>
#include <mutex>
#include <string>
#include <string_view>
#include <vector>

#include "stop.h"
#include "tslang_export.h"

#if defined(_MSC_VER) && !defined(__clang__) && !defined(_DEBUG)
// for size, not for speed: the time goes into the network. A debug build has no optimization to turn.
#pragma optimize("s", on)
#endif

namespace
{

using Clock = std::chrono::steady_clock;
using std::chrono::milliseconds;

#ifdef _WIN32
using Socket = SOCKET;
const Socket NO_SOCKET = INVALID_SOCKET;
const int SEND_FLAGS = 0;

int last_error()
{
    return WSAGetLastError();
}

bool would_block(int error)
{
    return error == WSAEWOULDBLOCK;
}

bool interrupted(int)
{
    return false;
}

void close_socket(Socket s)
{
    closesocket(s);
}

int wait_for(WSAPOLLFD *sockets, size_t count, int timeout)
{
    return WSAPoll(sockets, static_cast<ULONG>(count), timeout);
}

// not blocking, and not for the programs this one starts
void prepare(Socket s)
{
    u_long on = 1;
    ioctlsocket(s, static_cast<long>(FIONBIO), &on);
    SetHandleInformation(reinterpret_cast<HANDLE>(s), HANDLE_FLAG_INHERIT, 0);
}
#else
using Socket = int;
const Socket NO_SOCKET = -1;
#ifdef MSG_NOSIGNAL
// a client that is gone is an error here, and not a SIGPIPE that ends the program
const int SEND_FLAGS = MSG_NOSIGNAL;
#else
const int SEND_FLAGS = 0;
#endif

int last_error()
{
    return errno;
}

bool would_block(int error)
{
    return error == EAGAIN || error == EWOULDBLOCK;
}

// the collector stops threads with a signal
bool interrupted(int error)
{
    return error == EINTR;
}

void close_socket(Socket s)
{
    close(s);
}

int wait_for(pollfd *sockets, size_t count, int timeout)
{
    return poll(sockets, static_cast<nfds_t>(count), timeout);
}

void prepare(Socket s)
{
    fcntl(s, F_SETFL, fcntl(s, F_GETFL, 0) | O_NONBLOCK);
    fcntl(s, F_SETFD, FD_CLOEXEC);
}
#endif

#ifdef _WIN32
using PollEntry = WSAPOLLFD;
#else
using PollEntry = pollfd;
#endif

constexpr size_t MAX_HEAD = 65536;
constexpr size_t MAX_CHUNK_LINE = 1024;
constexpr size_t MAX_CONNECTIONS = 128;
constexpr size_t PIECE = 16384;
// for a client that was turned away to read why
constexpr milliseconds DRAIN_TIME(2000);

// What is taken out with tslang_http_request_length and tslang_http_request_copy_to
enum
{
    REQUEST_METHOD,
    REQUEST_URL,
    REQUEST_HEADERS,
    REQUEST_BODY
};

struct Request
{
    Socket socket = NO_SOCKET;
    std::string method;
    std::string url;
    // "name: value\r\n" for each
    std::string headers;
    std::string body;
};

enum class Reading
{
    head,
    body,
    chunkSize,
    chunk,
    chunkEnd,
    trailers,
    done,
    // answered with an error; what still comes is thrown away
    draining
};

struct Connection
{
    std::unique_ptr<Request> request;
    Reading reading = Reading::head;
    // what has come and is not used yet
    std::string input;
    // of the body or of the chunk
    size_t left = 0;
    size_t trailerBytes = 0;
    bool any = false;
    // something came after the head already
    bool more = false;
    Clock::time_point deadline;
};

using Connections = std::vector<std::unique_ptr<Connection>>;

struct Server
{
    Socket listener = NO_SOCKET;
    // a datagram to itself makes it readable for good: that ends the wait in poll
    Socket waker = NO_SOCKET;
    int port = 0;
    milliseconds timeout{0};
    size_t maxBody = 0;

    std::mutex lock;
    std::condition_variable changed;
    // the oldest first; no more than there are connections
    Connections ready;
    bool closed = false;
    bool polling = false;
    // threads in tslang_http_server_next
    int users = 0;

    // for the thread that has `polling`
    Connections connections;
    Clock::time_point lastPoll;
};

// whether they are the same but for capitals; `b` has none
bool same_text(std::string_view a, std::string_view b)
{
    if (a.size() != b.size())
    {
        return false;
    }

    for (size_t i = 0; i < a.size(); i++)
    {
        const char c = a[i] >= 'A' && a[i] <= 'Z' ? static_cast<char>(a[i] + 32) : a[i];
        if (c != b[i])
        {
            return false;
        }
    }

    return true;
}

// a character of a method or of a header's name (RFC 9110, 5.6.2)
bool is_token(std::string_view text)
{
    for (const char c : text)
    {
        const bool letter = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9');
        if (!letter && (c == 0 || strchr("!#$%&'*+-.^_`|~", c) == nullptr))
        {
            return false;
        }
    }

    return !text.empty();
}

const char *reason(int status)
{
    switch (status)
    {
    case 200:
        return "OK";
    case 201:
        return "Created";
    case 202:
        return "Accepted";
    case 204:
        return "No Content";
    case 301:
        return "Moved Permanently";
    case 302:
        return "Found";
    case 303:
        return "See Other";
    case 304:
        return "Not Modified";
    case 307:
        return "Temporary Redirect";
    case 308:
        return "Permanent Redirect";
    case 400:
        return "Bad Request";
    case 401:
        return "Unauthorized";
    case 403:
        return "Forbidden";
    case 404:
        return "Not Found";
    case 405:
        return "Method Not Allowed";
    case 408:
        return "Request Timeout";
    case 409:
        return "Conflict";
    case 413:
        return "Content Too Large";
    case 431:
        return "Request Header Fields Too Large";
    case 500:
        return "Internal Server Error";
    case 501:
        return "Not Implemented";
    case 503:
        return "Service Unavailable";
    case 505:
        return "HTTP Version Not Supported";
    default:
        // it may be empty
        return "";
    }
}

// Not inlined: appending is most of what is done here.
#ifdef _MSC_VER
__declspec(noinline)
#else
__attribute__((noinline))
#endif
void add(std::string &text, std::string_view more)
{
    text.append(more.data(), more.size());
}

// with zeros before it, for `digits` of them
void add_number(std::string &text, size_t value, size_t digits = 1)
{
    char buffer[20];
    size_t at = sizeof(buffer);
    for (; value > 0 || digits > 0; value /= 10)
    {
        buffer[--at] = static_cast<char>('0' + value % 10);
        digits -= digits > 0 ? 1 : 0;
    }

    add(text, std::string_view(buffer + at, sizeof(buffer) - at));
}

// "Thu, 31 Dec 2026 12:00:00 GMT", in English whatever the locale is
void add_date(std::string &text)
{
    const time_t now = time(nullptr);
    tm t = {};
#ifdef _WIN32
    gmtime_s(&t, &now);
#else
    gmtime_r(&now, &t);
#endif
    add(text, std::string_view("Sun, Mon, Tue, Wed, Thu, Fri, Sat, ").substr(static_cast<size_t>(t.tm_wday) * 5, 5));
    add_number(text, static_cast<size_t>(t.tm_mday), 2);
    add(text, std::string_view(" Jan  Feb  Mar  Apr  May  Jun  Jul  Aug  Sep  Oct  Nov  Dec ")
                  .substr(static_cast<size_t>(t.tm_mon) * 5, 5));
    add_number(text, static_cast<size_t>(t.tm_year) + 1900);
    const int times[] = {t.tm_hour, t.tm_min, t.tm_sec};
    char before = ' ';
    for (const int part : times)
    {
        add(text, std::string_view(&before, 1));
        add_number(text, static_cast<size_t>(part), 2);
        before = ':';
    }

    add(text, " GMT");
}

std::string first_lines(int status)
{
    std::string text = "HTTP/1.1 ";
    add_number(text, static_cast<size_t>(status));
    add(text, " ");
    add(text, reason(status));
    add(text, "\r\nDate: ");
    add_date(text);
    add(text, "\r\nConnection: close\r\n");
    return text;
}

// Sends all of it; false when the client is gone or takes nothing for `timeout`.
bool send_all(Socket s, const char *data, size_t count, milliseconds timeout)
{
    while (count > 0)
    {
        const size_t part = std::min<size_t>(count, 1 << 20);
        const auto sent = send(s, data, static_cast<int>(part), SEND_FLAGS);
        if (sent > 0)
        {
            data += sent;
            count -= static_cast<size_t>(sent);
            continue;
        }

        const int error = last_error();
        if (interrupted(error))
        {
            continue;
        }

        if (!would_block(error))
        {
            return false;
        }

        const Clock::time_point end = Clock::now() + timeout;
        for (;;)
        {
            PollEntry entry = {};
            entry.fd = s;
            entry.events = POLLOUT;
            const auto left = std::chrono::duration_cast<milliseconds>(end - Clock::now()).count();
            const int got = left <= 0 ? 0 : wait_for(&entry, 1, static_cast<int>(left));
            if (got > 0)
            {
                break;
            }

            if (got == 0 || !interrupted(last_error()))
            {
                return false;
            }
        }
    }

    return true;
}

// The head of a request, without the empty line at its end: 0, or the status that turns it away.
int read_head(Connection &c, std::string_view head, size_t maxBody)
{
    // A 0 would end a text early, and a line break by itself is one for some and not for others: neither is let in.
    for (size_t i = 0; i < head.size(); i++)
    {
        if (head[i] == 0 || (head[i] == '\n' && (i == 0 || head[i - 1] != '\r')) ||
            (head[i] == '\r' && (i + 1 == head.size() || head[i + 1] != '\n')))
        {
            return 400;
        }
    }

    size_t end = std::min(head.find("\r\n"), head.size());
    const std::string_view line = head.substr(0, end);
    const size_t first = line.find(' ');
    const size_t second = first == std::string_view::npos ? first : line.find(' ', first + 1);
    if (second == std::string_view::npos)
    {
        return 400;
    }

    Request &r = *c.request;
    r.method = line.substr(0, first);
    r.url = line.substr(first + 1, second - first - 1);
    const std::string_view version = line.substr(second + 1);
    if (!is_token(r.method) || r.url.empty())
    {
        return 400;
    }

    for (const char ch : r.url)
    {
        if (static_cast<unsigned char>(ch) <= 32 || ch == 127)
        {
            return 400;
        }
    }

    if (version != "HTTP/1.1" && version != "HTTP/1.0")
    {
        return version.substr(0, 5) == "HTTP/" ? 505 : 400;
    }

    int hosts = 0;
    bool hasLength = false;
    bool chunked = false;
    bool expects = false;
    uint64_t length = 0;
    while (end < head.size())
    {
        const size_t start = end + 2;
        end = std::min(head.find("\r\n", start), head.size());
        const std::string_view field = head.substr(start, end - start);
        const size_t colon = field.find(':');
        // a space before the colon, or a line that goes on from the one before, is no name
        if (colon == std::string_view::npos || !is_token(field.substr(0, colon)))
        {
            return 400;
        }

        const std::string_view name = field.substr(0, colon);
        const size_t from = field.find_first_not_of(" \t", colon + 1);
        const std::string_view value = from == std::string_view::npos
                                           ? std::string_view()
                                           : field.substr(from, field.find_last_not_of(" \t") - from + 1);
        if (same_text(name, "host"))
        {
            hosts++;
        }
        else if (same_text(name, "content-length"))
        {
            // two would let this server and a proxy before it see two bodies
            if (hasLength || value.empty() || value.size() > 18 ||
                value.find_first_not_of("0123456789") != std::string_view::npos)
            {
                return 400;
            }

            hasLength = true;
            for (const char digit : value)
            {
                length = length * 10 + static_cast<uint64_t>(digit - '0');
            }
        }
        else if (same_text(name, "transfer-encoding"))
        {
            if (chunked || !same_text(value, "chunked"))
            {
                return 501;
            }

            chunked = true;
        }
        else if (same_text(name, "expect"))
        {
            expects = same_text(value, "100-continue");
        }

        add(r.headers, name);
        add(r.headers, ": ");
        add(r.headers, value);
        add(r.headers, "\r\n");
    }

    if ((version == "HTTP/1.1" && hosts != 1) || (chunked && (hasLength || version == "HTTP/1.0")))
    {
        return 400;
    }

    if (length > maxBody)
    {
        return 413;
    }

    c.left = static_cast<size_t>(length);
    c.reading = chunked ? Reading::chunkSize : length > 0 ? Reading::body : Reading::done;
    if (expects && version == "HTTP/1.1" && c.reading != Reading::done && !c.more)
    {
        // what does not fit into an empty send buffer is a client that is gone
        const char go[] = "HTTP/1.1 100 Continue\r\n\r\n";
        send(r.socket, go, sizeof(go) - 1, SEND_FLAGS);
    }

    return 0;
}

// Uses what has come: 0, or the status that turns the request away.
int read_input(Connection &c, size_t maxBody)
{
    size_t at = 0;
    int status = 0;
    bool more = true;
    while (more && status == 0)
    {
        more = false;
        const size_t available = c.input.size() - at;
        switch (c.reading)
        {
        case Reading::head: {
            // an empty line before a request is let pass (RFC 9112, 2.2)
            while (c.input.compare(at, 2, "\r\n") == 0)
            {
                at += 2;
            }

            const size_t end = c.input.find("\r\n\r\n", at);
            if ((end == std::string::npos ? c.input.size() : end) - at > MAX_HEAD)
            {
                status = 431;
            }
            else if (end != std::string::npos)
            {
                c.more = c.input.size() > end + 4;
                status = read_head(c, std::string_view(c.input).substr(at, end - at), maxBody);
                at = end + 4;
                more = true;
            }

            break;
        }

        case Reading::body:
        case Reading::chunk: {
            const size_t part = std::min(available, c.left);
            add(c.request->body, std::string_view(c.input).substr(at, part));
            at += part;
            c.left -= part;
            if (c.left == 0)
            {
                c.reading = c.reading == Reading::body ? Reading::done : Reading::chunkEnd;
                more = true;
            }

            break;
        }

        case Reading::chunkSize: {
            const size_t end = c.input.find("\r\n", at);
            if ((end == std::string::npos ? c.input.size() : end) - at > MAX_CHUNK_LINE)
            {
                status = 400;
                break;
            }

            if (end == std::string::npos)
            {
                break;
            }

            size_t size = 0;
            size_t digits = 0;
            for (; at < end; at++, digits++)
            {
                const char ch = c.input[at];
                const int digit = ch >= '0' && ch <= '9'   ? ch - '0'
                                  : ch >= 'a' && ch <= 'f' ? ch - 'a' + 10
                                  : ch >= 'A' && ch <= 'F' ? ch - 'A' + 10
                                                           : -1;
                if (digit < 0)
                {
                    break;
                }

                size = size * 16 + static_cast<size_t>(digit);
                if (size > maxBody)
                {
                    break;
                }
            }

            if (size > maxBody - c.request->body.size())
            {
                status = 413;
            }
            else if (digits == 0 || (at < end && c.input[at] != ';' && c.input[at] != ' ' && c.input[at] != '\t'))
            {
                status = 400;
            }
            else
            {
                at = end + 2;
                c.left = size;
                c.reading = size == 0 ? Reading::trailers : Reading::chunk;
                more = true;
            }

            break;
        }

        case Reading::chunkEnd:
            if (available >= 2)
            {
                if (c.input.compare(at, 2, "\r\n") != 0)
                {
                    status = 400;
                    break;
                }

                at += 2;
                c.reading = Reading::chunkSize;
                more = true;
            }

            break;

        case Reading::trailers: {
            // headers after the body: read, and not given on
            const size_t end = c.input.find("\r\n", at);
            if ((end == std::string::npos ? c.input.size() : end) - at + c.trailerBytes > MAX_HEAD)
            {
                status = 431;
            }
            else if (end != std::string::npos)
            {
                c.trailerBytes += end + 2 - at;
                c.reading = end == at ? Reading::done : Reading::trailers;
                at = end + 2;
                more = true;
            }

            break;
        }

        case Reading::done:
        case Reading::draining:
            break;
        }
    }

    c.input.erase(0, at);
    return status;
}

void turn_away(Connection &c, int status)
{
    std::string answer = first_lines(status);
    add(answer, "Content-Length: 0\r\n\r\n");
    send(c.request->socket, answer.data(), static_cast<int>(answer.size()), SEND_FLAGS);
    // Closing at once, with something of the client's not read, would take the answer back from it.
#ifdef _WIN32
    shutdown(c.request->socket, SD_SEND);
#else
    shutdown(c.request->socket, SHUT_WR);
#endif
    c.reading = Reading::draining;
    c.input.clear();
    c.input.shrink_to_fit();
    c.request->body.clear();
    c.request->body.shrink_to_fit();
    c.deadline = Clock::now() + DRAIN_TIME;
}

// Takes in what has come, and says in `some` whether anything has. False: the connection is over.
bool receive(Connection &c, size_t maxBody, bool &some)
{
    char piece[PIECE];
    // not for ever, for the sake of the others
    for (int i = 0; i < 64 && c.reading != Reading::done; i++)
    {
        const auto got = recv(c.request->socket, piece, sizeof(piece), 0);
        if (got == 0)
        {
            return false;
        }

        if (got < 0)
        {
            const int error = last_error();
            if (interrupted(error))
            {
                continue;
            }

            return would_block(error);
        }

        some = true;
        if (c.reading == Reading::draining)
        {
            continue;
        }

        c.any = true;
        c.input.append(piece, static_cast<size_t>(got));
        const int status = read_input(c, maxBody);
        if (status != 0)
        {
            turn_away(c, status);
        }
    }

    return true;
}

void accept_all(Server &server)
{
    while (server.connections.size() < MAX_CONNECTIONS)
    {
        const Socket s = accept(server.listener, nullptr, nullptr);
        if (s == NO_SOCKET)
        {
            if (interrupted(last_error()))
            {
                continue;
            }

            return;
        }

        prepare(s);
        const int on = 1;
        setsockopt(s, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char *>(&on), sizeof(on));
        auto c = std::make_unique<Connection>();
        c->request = std::make_unique<Request>();
        c->request->socket = s;
        c->deadline = Clock::now() + server.timeout;
        server.connections.push_back(std::move(c));
    }
}

// Waits until something comes, and gives the requests that are whole now.
void poll_once(Server &server, Connections &whole)
{
    Connections &connections = server.connections;
    Clock::time_point now = Clock::now();
    // the time all threads were in handlers is not the clients'
    for (auto &c : connections)
    {
        c->deadline += now - server.lastPoll;
    }

    std::vector<PollEntry> entries(connections.size() + 2);
    entries[0].fd = server.waker;
    entries[0].events = POLLIN;
    entries[1].fd = server.listener;
    entries[1].events = POLLIN;
    size_t count = 2;
    long long wait = -1;
    for (const auto &c : connections)
    {
        entries[count].fd = c->request->socket;
        entries[count++].events = POLLIN;
        // one more, as the part of a millisecond is cut off
        const auto left = std::chrono::duration_cast<milliseconds>(c->deadline - now).count() + 1;
        wait = wait < 0 ? std::max<long long>(left, 0) : std::min<long long>(wait, std::max<long long>(left, 0));
    }

    // full: the next ones wait in the system's queue, and are not asked for, as poll would return at once
    if (connections.size() >= MAX_CONNECTIONS)
    {
        entries[1].events = 0;
    }

    const int got = wait_for(entries.data(), count, stop_slice(static_cast<int>(std::min<long long>(wait, 1 << 30))));
    if (got < 0 && !interrupted(last_error()))
    {
        // no memory for it, say: not a loop at full speed
#ifdef _WIN32
        Sleep(10);
#else
        usleep(10000);
#endif
    }

    now = Clock::now();
    server.lastPoll = now;
    size_t kept = 0;
    for (size_t i = 0; i < connections.size(); i++)
    {
        Connection &c = *connections[i];
        bool open = true;
        const bool late = now >= c.deadline;
        // A late one is read once more: this thread may have been stopped between poll and the clock, by the collector or
        // on a busy computer, and what came meanwhile is in time.
        bool some = false;
        if (late || (got > 0 && entries[i + 2].revents != 0))
        {
            open = receive(c, server.maxBody, some);
        }

        if (open && late && !some)
        {
            // one that sent nothing gets nothing: a browser's spare connection
            open = c.any && c.reading != Reading::draining;
            if (open)
            {
                turn_away(c, 408);
            }
        }

        if (open && c.reading == Reading::done)
        {
            whole.push_back(std::move(connections[i]));
            continue;
        }

        if (!open)
        {
            close_socket(c.request->socket);
            continue;
        }

        if (kept != i)
        {
            connections[kept] = std::move(connections[i]);
        }

        kept++;
    }

    connections.resize(kept);
    if (got > 0 && entries[1].revents != 0)
    {
        accept_all(server);
    }
}

// with the lock, and no thread in tslang_http_server_next
void release(Server &server)
{
    for (Connections *all : {&server.connections, &server.ready})
    {
        for (auto &c : *all)
        {
            close_socket(c->request->socket);
        }

        all->clear();
    }

    for (Socket *s : {&server.listener, &server.waker})
    {
        if (*s != NO_SOCKET)
        {
            close_socket(*s);
            *s = NO_SOCKET;
        }
    }
}

// with the lock: tslang_http_server_next gives no more requests
void end(Server &server)
{
    server.closed = true;
    send(server.waker, "", 1, SEND_FLAGS);
    server.changed.notify_all();
}

Socket make_waker()
{
    const Socket s = socket(AF_INET, SOCK_DGRAM, 0);
    if (s == NO_SOCKET)
    {
        return s;
    }

    sockaddr_in address = {};
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    socklen_t length = sizeof(address);
    sockaddr *any = reinterpret_cast<sockaddr *>(&address);
    prepare(s);
    // connected to itself, it takes nothing from others
    if (bind(s, any, length) != 0 || getsockname(s, any, &length) != 0 || connect(s, any, length) != 0)
    {
        close_socket(s);
        return NO_SOCKET;
    }

    return s;
}

// 0, or why not: see tslang_http_server_port
int listen_on(Server &server, const char *host, int port)
{
#ifdef _WIN32
    static const int started = [] {
        WSADATA data;
        return WSAStartup(MAKEWORD(2, 2), &data);
    }();
    if (started != 0)
    {
        return -4;
    }
#endif

    std::string number;
    add_number(number, static_cast<size_t>(port));
    addrinfo hints = {};
    hints.ai_family = AF_UNSPEC;
    hints.ai_socktype = SOCK_STREAM;
    hints.ai_flags = AI_PASSIVE;
    addrinfo *found = nullptr;
    if (getaddrinfo(host, number.c_str(), &hints, &found) != 0 || found == nullptr)
    {
        return -3;
    }

    int result = -4;
    const Socket s = socket(found->ai_family, found->ai_socktype, found->ai_protocol);
    if (s != NO_SOCKET)
    {
        prepare(s);
        const int on = 1;
#ifdef _WIN32
        // without it another program could take the same port, and get the requests
        setsockopt(s, SOL_SOCKET, SO_EXCLUSIVEADDRUSE, reinterpret_cast<const char *>(&on), sizeof(on));
#else
        // else a server cannot start again while connections of the last one are being forgotten
        setsockopt(s, SOL_SOCKET, SO_REUSEADDR, &on, sizeof(on));
#endif
        if (bind(s, found->ai_addr, static_cast<socklen_t>(found->ai_addrlen)) == 0 && listen(s, SOMAXCONN) == 0)
        {
            sockaddr_storage address = {};
            socklen_t length = sizeof(address);
            getsockname(s, reinterpret_cast<sockaddr *>(&address), &length);
            server.port = ntohs(address.ss_family == AF_INET6
                                    ? reinterpret_cast<sockaddr_in6 *>(&address)->sin6_port
                                    : reinterpret_cast<sockaddr_in *>(&address)->sin_port);
            server.listener = s;
            server.waker = make_waker();
            result = server.waker == NO_SOCKET ? -4 : 0;
        }
        else
        {
            const int error = last_error();
#ifdef _WIN32
            result = error == WSAEADDRINUSE ? -1 : error == WSAEACCES ? -2 : error == WSAEADDRNOTAVAIL ? -3 : -4;
#else
            result = error == EADDRINUSE ? -1 : error == EACCES ? -2 : error == EADDRNOTAVAIL ? -3 : -4;
#endif
            close_socket(s);
        }
    }

    freeaddrinfo(found);
    return result;
}

const std::string &part_of(const Request &r, int which)
{
    return which == REQUEST_METHOD    ? r.method
           : which == REQUEST_URL     ? r.url
           : which == REQUEST_HEADERS ? r.headers
                                      : r.body;
}

} // namespace

extern "C"
{

// Always a handle. It is not freed: a thread may call tslang_http_server_close at any time. Its sockets are.
TSLANG_EXPORT void *tslang_http_server_new(const char *host, int port, int timeout, int maxBody)
{
    Server *server = new Server();
    server->timeout = milliseconds(timeout);
    server->maxBody = static_cast<size_t>(maxBody);
    server->lastPoll = Clock::now();
    const int result = listen_on(*server, host, port);
    if (result != 0)
    {
        server->port = result;
        server->closed = true;
        release(*server);
    }

    return server;
}

// The port, or why there is none: -1 it is in use, -2 it is not allowed, -3 no such address, -4 anything else
TSLANG_EXPORT int tslang_http_server_port(void *handle)
{
    return static_cast<Server *>(handle)->port;
}

// The next request, which tslang_http_request_answer takes back; null once the server is closed.
TSLANG_EXPORT void *tslang_http_server_next(void *handle)
{
    Server &server = *static_cast<Server *>(handle);
    Connections whole;
    Request *next = nullptr;
    std::unique_lock<std::mutex> lock(server.lock);
    server.users++;
    // the handler that ran on this thread is done
    stop_hold(false);
    while (!server.closed)
    {
        if (stop_take())
        {
            end(server);
            break;
        }

        if (!server.ready.empty())
        {
            next = server.ready.front()->request.release();
            server.ready.erase(server.ready.begin());
            stop_hold(true);
            break;
        }

        if (server.polling)
        {
            if (stop_watched())
            {
                server.changed.wait_for(lock, milliseconds(stop_slice(-1)));
            }
            else
            {
                server.changed.wait(lock);
            }

            continue;
        }

        server.polling = true;
        lock.unlock();
        poll_once(server, whole);
        lock.lock();
        server.polling = false;
        for (auto &c : whole)
        {
            server.ready.push_back(std::move(c));
        }

        whole.clear();
        // for the requests, and for one of them to wait for the connections from here on
        server.changed.notify_all();
    }

    server.users--;
    if (server.closed && server.users == 0)
    {
        release(server);
    }

    return next;
}

// No more requests. One that a handler has is still answered; the others are dropped.
TSLANG_EXPORT void tslang_http_server_close(void *handle)
{
    Server &server = *static_cast<Server *>(handle);
    std::lock_guard<std::mutex> lock(server.lock);
    if (server.closed)
    {
        return;
    }

    end(server);
    if (server.users == 0)
    {
        release(server);
    }
}

// `which`: 0 the method, 1 the url, 2 the headers, 3 the body
TSLANG_EXPORT int tslang_http_request_length(void *request, int which)
{
    return static_cast<int>(part_of(*static_cast<Request *>(request), which).size());
}

TSLANG_EXPORT void tslang_http_request_copy_to(void *request, int which, void *buffer, int count)
{
    memcpy(buffer, part_of(*static_cast<Request *>(request), which).data(), static_cast<size_t>(count));
}

// Sends the answer, closes the connection and frees the request. `headers` is "name: value\r\n" for each.
TSLANG_EXPORT void tslang_http_request_answer(void *handle, void *request, int status, const char *headers,
                                              const void *body, int count)
{
    const milliseconds timeout = static_cast<Server *>(handle)->timeout;
    Request *r = static_cast<Request *>(request);
    std::string head = first_lines(status);
    const std::string_view all = headers;
    for (size_t at = 0; at < all.size();)
    {
        const size_t end = std::min(all.find("\r\n", at), all.size());
        const std::string_view name = all.substr(at, std::min(all.find(':', at), end) - at);
        // What says where the answer ends is this server's to say. A Response of fetch has its own.
        if (!same_text(name, "content-length") && !same_text(name, "transfer-encoding") &&
            !same_text(name, "connection") && !same_text(name, "date"))
        {
            add(head, all.substr(at, end - at));
            add(head, "\r\n");
        }

        at = end + 2;
    }

    // these have no body (RFC 9110, 6.4.1)
    const bool none = status == 204 || status == 304;
    if (!none)
    {
        add(head, "Content-Length: ");
        add_number(head, static_cast<size_t>(count));
        add(head, "\r\n");
    }

    add(head, "\r\n");
    size_t left = none || r->method == "HEAD" ? 0 : static_cast<size_t>(count);
    const char *data = static_cast<const char *>(body);
    if (left > 0 && left <= PIECE)
    {
        add(head, std::string_view(data, left));
        left = 0;
    }

    if (send_all(r->socket, head.data(), head.size(), timeout) && left > 0)
    {
        send_all(r->socket, data, left, timeout);
    }

    close_socket(r->socket);
    delete r;
}
}
