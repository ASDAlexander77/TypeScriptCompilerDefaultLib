"""The client of tests/http_server_raw.ts: sends what fetch would not to an http.Server on 127.0.0.1.

    python scripts/http_server_client.py PORT

The server answers with the method, the url, the header "x-test" and the body, has a maxBody of 1000 and a timeout of
1500 ms. Prints each check that is wrong, and "N checks, M wrong". Standard library only.
"""
import socket
import sys
import threading
import time

PORT = int(sys.argv[1])
checks = 0
wrong = 0
lock = threading.Lock()


def check(name, got, expected):
    global checks, wrong
    with lock:
        checks += 1
        if got != expected:
            wrong += 1
            print(f"wrong: {name}: got {got!r:.300}, not {expected!r:.300}")


def connect():
    s = socket.create_connection(("127.0.0.1", PORT), 20)
    return s


def answer(s):
    data = b""
    while True:
        try:
            part = s.recv(65536)
        except ConnectionError:
            break
        if not part:
            break
        data += part
    s.close()
    return data


def split(data):
    head, _, body = data.partition(b"\r\n\r\n")
    status = int(head.split(b" ")[1]) if head.startswith(b"HTTP/1.1 ") else 0
    return status, head, body


def ask(*parts, pause=0.0):
    s = connect()
    try:
        for part in parts:
            s.sendall(part)
            if pause:
                time.sleep(pause)
    except ConnectionError:
        pass
    return split(answer(s))


HOST = b"Host: x\r\n"


def status(name, expected, *parts, pause=0.0):
    check(name, ask(*parts, pause=pause)[0], expected)


def body(name, expected, *parts, pause=0.0):
    code, _, got = ask(*parts, pause=pause)
    check(name, (code, got), (200, expected))


def well_formed():
    body("plain", b"GET /a?b=c%20d  ", b"GET /a?b=c%20d HTTP/1.1\r\n" + HOST + b"\r\n")
    body("1.0 without Host", b"GET /  ", b"GET / HTTP/1.0\r\n\r\n")
    body("an empty line first", b"GET /  ", b"\r\nGET / HTTP/1.1\r\n" + HOST + b"\r\n")
    whole = b"POST /p HTTP/1.1\r\n" + HOST + b"X-Test:  one \r\nContent-Length: 5\r\n\r\nhello"
    body("a body", b"POST /p one hello", whole)
    body("a byte at a time", b"POST /p one hello", *[whole[i:i + 1] for i in range(len(whole))], pause=0.001)
    body("a header twice", b"GET / a, b ", b"GET / HTTP/1.1\r\n" + HOST + b"X-Test: a\r\nx-test: b\r\n\r\n")
    chunked = b"POST /c HTTP/1.1\r\n" + HOST + b"Transfer-Encoding: Chunked\r\n\r\n"
    data = b"5\r\nhello\r\n6;ext=1\r\n world\r\n0\r\nTrailer: x\r\n\r\n"
    body("chunks", b"POST /c  hello world", chunked + data)
    body("chunks in pieces", b"POST /c  hello world", chunked, *[data[i:i + 1] for i in range(len(data))], pause=0.001)
    body("no chunk", b"POST /c  ", chunked + b"0\r\n\r\n")
    body("the largest body", b"POST /m  " + b"m" * 1000,
         b"POST /m HTTP/1.1\r\n" + HOST + b"Content-Length: 1000\r\n\r\n" + b"m" * 1000)

    code, head, got = ask(b"HEAD /h HTTP/1.1\r\n" + HOST + b"\r\n")
    check("HEAD", (code, got, b"Content-Length: 9" in head), (200, b"", True))
    check("Date", b"\r\nDate: " in head and b" GMT\r\n" in head, True)
    check("closes", head.count(b"Connection: close"), 1)

    # Expect: the body is sent once the server says so
    s = connect()
    s.sendall(b"POST /e HTTP/1.1\r\n" + HOST + b"Expect: 100-continue\r\nContent-Length: 2\r\n\r\n")
    check("100", s.recv(100), b"HTTP/1.1 100 Continue\r\n\r\n")
    s.sendall(b"ok")
    check("after 100", split(answer(s))[2], b"POST /e  ok")

    code, head, got = ask(b"GET /headers HTTP/1.1\r\n" + HOST + b"\r\n")
    check("the server's own headers", (code, head.count(b"Content-Length:"), b"content-length" in head,
                                       b"transfer-encoding" in head, b"x-kept: yes" in head, got),
          (200, 1, False, False, True, b"four"))
    code, head, got = ask(b"GET /nocontent HTTP/1.1\r\n" + HOST + b"\r\n")
    check("204", (code, b"Content-Length" in head, got), (204, False, b""))
    code, _, got = ask(b"GET /throw HTTP/1.1\r\n" + HOST + b"\r\n")
    check("a throw", (code, got), (500, b""))
    code, head, got = ask(b"GET /split HTTP/1.1\r\n" + HOST + b"\r\n")
    check("a line break in a header", (code, b"injected" in head), (500, False))
    status("no status", 500, b"GET /status HTTP/1.1\r\n" + HOST + b"\r\n")
    code, _, got = ask(b"GET /large HTTP/1.1\r\n" + HOST + b"\r\n")
    check("a large answer", (code, len(got), got.count(b"z")), (200, 5000000, 5000000))


def malformed():
    get = b"GET / HTTP/1.1\r\n"
    status("no request line", 400, b"hello\r\n\r\n")
    status("no version", 400, b"GET /\r\n\r\n")
    status("version 2", 505, b"GET / HTTP/2.0\r\n" + HOST + b"\r\n")
    status("a space in the url", 400, b"GET /a b HTTP/1.1\r\n" + HOST + b"\r\n")
    status("a method that is none", 400, b"G(T / HTTP/1.1\r\n" + HOST + b"\r\n")
    status("no Host", 400, get + b"\r\n")
    status("two Hosts", 400, get + HOST + HOST + b"\r\n")
    status("no colon", 400, get + HOST + b"hello\r\n\r\n")
    status("a space before the colon", 400, get + HOST + b"X-Test : a\r\n\r\n")
    status("a header on two lines", 400, get + HOST + b"X-Test: a\r\n b\r\n\r\n")
    status("a 0", 400, get + HOST + b"X-Test: a\0b\r\n\r\n")
    status("a line feed", 400, get + HOST + b"X-Test: a\nX: b\r\n\r\n")
    status("a carriage return", 400, get + HOST + b"X-Test: a\rb\r\n\r\n")
    status("a length that is none", 400, get + HOST + b"Content-Length: +5\r\n\r\nhello")
    status("two lengths", 400, get + HOST + b"Content-Length: 5\r\nContent-Length: 5\r\n\r\nhello")
    status("a length and chunks", 400, get + HOST + b"Content-Length: 5\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\n")
    status("an encoding", 501, get + HOST + b"Transfer-Encoding: gzip, chunked\r\n\r\n")
    status("too long", 413, get + HOST + b"Content-Length: 1001\r\n\r\n")
    status("far too long", 413, get + HOST + b"Content-Length: 999999999999999999\r\n\r\n")
    status("too long, and sent", 413, get + HOST + b"Content-Length: 3000000\r\n\r\n", b"x" * 3000000)
    chunked = get + HOST + b"Transfer-Encoding: chunked\r\n\r\n"
    status("a chunk too long", 413, chunked + b"3e9\r\n")
    status("chunks too long", 413, chunked + b"1f4\r\n" + b"x" * 500 + b"\r\n1f5\r\n")
    status("a very large chunk", 413, chunked + b"ffffffffffffffffffffffff\r\n")
    status("no size", 400, chunked + b"\r\n")
    status("a size that is none", 400, chunked + b"5x\r\nhello\r\n0\r\n\r\n")
    status("a chunk longer than it says", 400, chunked + b"4\r\nhello\r\n0\r\n\r\n")
    status("a head without an end", 431, get + b"X-Test: " + b"a" * 70000)
    status("trailers without an end", 431, chunked + b"0\r\n", b"X: " + b"a" * 70000)


def slow():
    # Idle ones and one that stops in the middle hold up nobody, though the server has few threads.
    idle = [connect() for _ in range(20)]
    half = connect()
    half.sendall(b"GET / HTTP/1.1\r\nHo")
    start = time.time()
    body("beside idle ones", b"GET /  ", b"GET / HTTP/1.1\r\n" + HOST + b"\r\n")
    check("at once", time.time() - start < 1.0, True)
    check("408", split(answer(half))[0], 408)
    check("nothing for nothing", [answer(s) for s in idle], [b""] * 20)
    took = time.time() - start
    check("in time", 1.0 < took < 6.0, True)

    # gone before the answer, and in the middle of it
    for _ in range(20):
        s = connect()
        s.sendall(b"GET /large HTTP/1.1\r\n" + HOST + b"\r\n")
        s.close()
    body("after those that left", b"GET /  ", b"GET / HTTP/1.1\r\n" + HOST + b"\r\n")


def many():
    # more than the server takes at once
    def one(n):
        for i in range(4):
            text = f"{n}-{i}".encode()
            body("many", b"POST /" + text + b"  " + text,
                 b"POST /" + text + b" HTTP/1.1\r\n" + HOST + b"Content-Length: " + str(len(text)).encode() + b"\r\n\r\n" + text)

    threads = [threading.Thread(target=one, args=(n,)) for n in range(40)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    waiting = []
    for i in range(200):
        s = connect()
        s.sendall(b"GET /" + str(i).encode() + b" HTTP/1.1\r\n" + HOST + b"\r\n")
        waiting.append(s)
    for i, s in enumerate(waiting):
        check("one of 200", split(answer(s))[2], b"GET /" + str(i).encode() + b"  ")

    # silent ones, more than the server holds: the next is answered once their time is up
    silent = [connect() for _ in range(150)]
    body("after silent ones", b"GET /  ", b"GET / HTTP/1.1\r\n" + HOST + b"\r\n")
    for s in silent:
        s.close()


well_formed()
malformed()
slow()
many()
print(f"{checks} checks, {wrong} wrong")
sys.exit(1 if wrong else 0)
