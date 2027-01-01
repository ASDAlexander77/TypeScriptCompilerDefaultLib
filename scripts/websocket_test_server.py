"""The WebSocket server tests/websocket.ts talks to, on 127.0.0.1. tests.ps1 and tests.sh start it.

    python scripts/websocket_test_server.py PORT_FILE

Listens on a free port and writes its number to PORT_FILE. The path of a connection picks what the
server does; it is written on bare sockets, as most of that is what a WebSocket library would not do.
Standard library only.
"""
import base64
import hashlib
import os
import socket
import struct
import sys
import threading
import time

TEXT, BINARY, CLOSE, PING, PONG = 1, 2, 8, 9, 10
LIFETIME_SECONDS = 3 * 60 * 60  # should the runner die without stopping it

last_close = "none"
# all of them: one that came after the code a test asks for does not hide it
closes = []


def frame(opcode, payload=b"", fin=True):
    head = bytes([(0x80 if fin else 0) | opcode])
    size = len(payload)
    if size < 126:
        head += bytes([size])
    elif size < 65536:
        head += b"\x7e" + struct.pack(">H", size)
    else:
        head += b"\x7f" + struct.pack(">Q", size)
    return head + payload


def close_frame(code, reason=b""):
    return frame(CLOSE, struct.pack(">H", code) + reason)


class Connection:
    def __init__(self, sock):
        self.sock = sock
        self.reader = sock.makefile("rb")

    def exactly(self, count):
        data = self.reader.read(count)
        if len(data) != count:
            raise EOFError
        return data

    def read_frame(self):
        first, second = self.exactly(2)
        # a client masks every frame (RFC 6455, 5.1)
        if not second & 0x80:
            raise ValueError("a frame without a mask")
        size = second & 0x7F
        if size == 126:
            size = struct.unpack(">H", self.exactly(2))[0]
        elif size == 127:
            size = struct.unpack(">Q", self.exactly(8))[0]
        mask = self.exactly(4)
        data = self.exactly(size)
        key = (mask * (size // 4 + 1))[:size]
        plain = (int.from_bytes(data, "big") ^ int.from_bytes(key, "big")).to_bytes(size, "big")
        return first & 0x80 != 0, first & 0x0F, plain

    def read_message(self):
        """(opcode, payload) of the next message or close frame."""
        opcode, whole = 0, b""
        while True:
            fin, op, data = self.read_frame()
            if op == CLOSE:
                return op, data
            if op in (PING, PONG):
                continue
            opcode = op or opcode
            whole += data
            if fin:
                return opcode, whole

    def finish(self, payload, told):
        """Answers the client's close frame. `told`: /last-close is to give it."""
        global last_close
        code = struct.unpack(">H", payload[:2])[0] if len(payload) >= 2 else 1005
        if told:
            last_close = f"{code} {payload[2:].decode()}"
            closes.append(last_close)
        self.sock.sendall(frame(CLOSE, payload))
        # the server ends the connection first (7.1.1)
        self.sock.shutdown(socket.SHUT_WR)
        # nothing may follow a close frame (RFC 6455, 5.5.1)
        self.read_frame()
        if told:
            last_close = "a frame after the close frame"

    def http(self, method, path, headers):
        """A plain request, for the tests of fetch: the body is the method, the cookies and the body it came with,
        unless the path asks for something else."""
        body = self.exactly(int(headers.get("content-length", "0")))
        path, _, query = path.partition("?")
        answer = f"{method} {headers.get('cookie', 'none')} ".encode() + body
        status, more = "200 OK", ""
        if path == "/http/set-cookie":
            more = "Set-Cookie: seen=yes; Path=/\r\n"
        elif path == "/http/redirect":
            status, more = "302 Found", "Set-Cookie: seen=yes; Path=/\r\nLocation: /http/echo\r\n"
        elif path == "/http/slow-redirect":
            time.sleep(0.4)
            status, more = "302 Found", "Location: /http/idle?0.4\r\n"
        elif path == "/http/idle":
            time.sleep(float(query))
        elif path == "/http/bytes":
            answer = bytes(range(256)) * 1000
        elif path == "/http/echo-body":
            answer = body
        elif path == "/http/x-headers":
            answer = ";".join(f"{k}={v}" for k, v in headers.items() if k.startswith("x-")).encode()
        # "/http/stale": says it keeps the connection, and closes it a moment later
        keeps = "keep-alive" if path == "/http/stale" else "close"
        size = f"Content-Length: {len(answer)}\r\n"
        if path == "/http/cut":
            size = "Content-Length: 1000\r\n"
        elif path == "/http/cut-chunked":
            size, answer = "Transfer-Encoding: chunked\r\n", b"5\r\nfirst\r\n"
        elif path == "/http/to-end":
            # no length: the body ends with the connection
            size = ""
        elif path == "/http/trickle":
            size, answer = "Content-Length: 30\r\n", b""
        elif path == "/http/flood":
            size, answer = "", b""
        head = f"HTTP/1.1 {status}\r\n{more}{size}Connection: {keeps}\r\n\r\n".encode()
        self.sock.sendall(head if method == "HEAD" else head + answer)
        if path == "/http/stale":
            time.sleep(0.005)
        elif path == "/http/trickle":
            for _ in range(30):
                time.sleep(0.1)
                self.sock.sendall(b".")
        elif path == "/http/flood":
            # as fast as the client takes it, for 4 seconds or until the client is gone
            end = time.monotonic() + 4
            while time.monotonic() < end:
                self.sock.sendall(bytes(65536))

    def serve(self):
        request = self.reader.readline().decode("latin-1")
        path = request.split(" ")[1]
        headers = {}
        while (line := self.reader.readline().decode("latin-1").strip()) != "":
            name, _, value = line.partition(":")
            headers[name.strip().lower()] = value.strip()

        if path.startswith("/http/"):
            self.http(request.split(" ")[0], path, headers)
            return

        if path == "/refuse":
            self.sock.sendall(b"HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
            return

        if path == "/no-answer":
            self.exactly(1)
            return

        key = headers["sec-websocket-key"]
        if path == "/bad-accept":
            key = "not the key"
        accept = base64.b64encode(hashlib.sha1((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()).digest()).decode()
        offered = [p.strip() for p in headers.get("sec-websocket-protocol", "").split(",")]
        protocol = "Sec-WebSocket-Protocol: chat.v2\r\n" if "chat.v2" in offered else ""
        # `early` goes out with the response, in one piece
        early = frame(TEXT, b"early") if path == "/early" else b""
        self.sock.sendall((
            "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
            f"Sec-WebSocket-Accept: {accept}\r\n{protocol}\r\n").encode() + early)

        send = self.sock.sendall
        if path == "/fragmented":
            send(frame(TEXT, b"one ", fin=False))
            send(frame(PING, b"are you there"))
            send(frame(0, "two \u20ac".encode()[:5], fin=False))
            send(frame(0, "two \u20ac".encode()[5:] + b" three"))
            _, op, data = self.read_frame()
            send(frame(TEXT, b"pong " + data if op == PONG else b"no pong"))
        elif path == "/server-close":
            send(frame(TEXT, b"bye"))
            send(close_frame(4001, b"all done"))
        elif path == "/server-close-empty":
            send(frame(CLOSE))
        elif path == "/drop":
            send(frame(TEXT, b"one"))
            time.sleep(0.2)
            return
        elif path == "/bad-utf8":
            send(frame(TEXT, b"\xff\xfe"))
        elif path == "/header":
            send(frame(TEXT, headers.get("x-test", "no header").encode()))
        elif path.startswith("/path"):
            send(frame(TEXT, path.encode()))
        elif path.startswith("/last-close"):
            # "?1009": once that code is in, from a client that did not wait for the server's close frame
            asked = path.partition("?")[2]
            told = None if asked else last_close
            give_up = time.monotonic() + 20
            while told is None and time.monotonic() < give_up:
                told = next((close for close in closes if close.startswith(asked)), None)
                if told is None:
                    time.sleep(0.02)
            if asked and told is not None:
                # (given once: the next one to ask waits for its own)
                closes.remove(told)
            send(frame(TEXT, (told or last_close).encode()))
        elif path == "/slow":
            # a message in two frames, the second in pieces: in its header, in its payload
            second = frame(0, b"y" * 200)
            for piece in (frame(TEXT, b"x", fin=False), second[:3], second[3:100], second[100:]):
                send(piece)
                time.sleep(0.5)
        elif path == "/big":
            send(frame(TEXT, b"x" * 1000))
            send(frame(TEXT, b"x" * 1001))
        elif path == "/big-fragments":
            for i in range(3):
                send(frame(BINARY if i == 0 else 0, b"x" * 400, fin=i == 2))
        elif path == "/count":
            for i in range(5):
                send(frame(TEXT, str(i).encode()))
            send(close_frame(1000))
        elif path.startswith("/idle"):
            time.sleep(float(path.partition("?")[2] or "1"))
            send(frame(TEXT, b"at last"))

        while True:
            op, data = self.read_message()
            if op == CLOSE:
                if path == "/late":
                    # messages on their way when the client closes
                    for _ in range(3):
                        send(frame(TEXT, b"late"))
                # "/other-test": of a test that runs at the same time as tests/websocket.ts, which asks for the last close
                self.finish(data, path != "/other-test")
                return
            send(frame(op, data))


def handle(sock):
    try:
        sock.settimeout(120)
        Connection(sock).serve()
    except (EOFError, OSError, ValueError, LookupError):
        pass
    finally:
        try:
            sock.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass
        sock.close()


def main():
    listener = socket.create_server(("127.0.0.1", 0))
    # written whole, then named: a runner that sees the file can read it
    port_file = sys.argv[1]
    with open(port_file + ".new", "w") as f:
        f.write(str(listener.getsockname()[1]))
    os.replace(port_file + ".new", port_file)

    timer = threading.Timer(LIFETIME_SECONDS, lambda: os._exit(0))
    timer.daemon = True
    timer.start()
    while True:
        sock, _ = listener.accept()
        threading.Thread(target=handle, args=(sock,), daemon=True).start()


main()
