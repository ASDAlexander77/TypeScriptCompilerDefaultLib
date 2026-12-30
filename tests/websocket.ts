// websocket server: scripts/websocket_test_server.py, which the runner starts; its paths are what is asked for here

function url(path: string): string {
    return process.getEnv("TSLANG_TEST_WEBSOCKET") + path;
}

function connectError(address: string): string {
    try {
        const ws = WebSocket.connect(address);
        ws.close();
    } catch (e: Error) {
        return e.message;
    }

    return "";
}

function text(ws: WebSocket): string {
    const message = ws.receive();
    assert(message != null, "a message");
    assert(!message.isBinary, "a text message");
    return message.text();
}

function echo() {
    const ws = WebSocket.connect(url("/echo"));
    assert(ws.isOpen, "open");
    assert(ws.protocol == "", "no protocol");

    ws.send("hello");
    assert(text(ws) == "hello", "hello");
    ws.send("");
    assert(text(ws) == "", "an empty message");
    ws.send("caf\u00e9 \u20ac \u{1F600}");
    assert(text(ws) == "caf\u00e9 \u20ac \u{1F600}", "not ASCII");

    // the three ways a frame gives its length: to 125, to 65535, and more
    for (const size of [125, 126, 65535, 65536, 300000]) {
        const long = "x".repeat(size);
        ws.send(long);
        const back = text(ws);
        assert(back.length == size, "length");
        assert(back == long, "long");
    }

    const bytes = new Uint8Array(1000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i;
    ws.sendBytes(bytes);
    const message = ws.receive();
    assert(message != null, "a binary message");
    assert(message.isBinary, "binary");
    const received = message.bytes();
    assert(received.length == 1000, "1000 bytes");
    for (let i = 0; i < received.length; i++) assert(received[i] == (i & 255), "byte");

    ws.sendBytes(new Uint8Array(0));
    const none = ws.receive();
    assert(none != null && none.isBinary && none.bytes().length == 0, "no bytes");

    // sent one after another, received in order
    for (let i = 0; i < 50; i++) ws.send(`m${i}`);
    for (let i = 0; i < 50; i++) assert(text(ws) == `m${i}`, "order");

    ws.close(4002, "enough");
    assert(!ws.isOpen, "not open");
    assert(ws.closeCode == 4002, "close code");
    assert(ws.receive() == null, "nothing after close");
    ws.close();

    let failed = false;
    try {
        ws.send("late");
    } catch (e: Error) {
        failed = true;
    }
    assert(failed, "send after close");

    const last = WebSocket.connect(url("/last-close"));
    assert(text(last) == "4002 enough", "the server saw the code and the reason");
    last.close();
}

function handshake() {
    const ws = WebSocket.connect(url("/echo"), { protocols: ["chat.v1", "chat.v2"] });
    assert(ws.protocol == "chat.v2", "protocol");
    ws.close();

    const header = WebSocket.connect(url("/header"), { headers: [["X-Test", "given"]] });
    assert(text(header) == "given", "header");
    header.close();

    const path = WebSocket.connect(url("/path/a?b=c&d=%20"));
    assert(text(path) == "/path/a?b=c&d=%20", "path and query");
    path.close();

    const early = WebSocket.connect(url("/early"));
    assert(text(early) == "early", "a message that came with the response");
    early.close();

    assert(connectError(url("/refuse")).includes("403"), "refused");
    assert(connectError(url("/bad-accept")) != "", "a wrong Sec-WebSocket-Accept");
    assert(connectError("ws://127.0.0.1:1/") != "", "nobody listens");
    assert(connectError("ftp://127.0.0.1/") != "", "not a WebSocket URL");

    let failed = false;
    try {
        WebSocket.connect(url("/echo"), { headers: [["X-Test", "a\r\nX-Other: b"]] });
    } catch (e: Error) {
        failed = true;
    }
    assert(failed, "a header of two lines");

    failed = false;
    try {
        WebSocket.connect(url("/echo"), { protocols: ["a\r\nX-Other: b"] });
    } catch (e: Error) {
        failed = true;
    }
    assert(failed, "a protocol of two lines");
}

function serverSide() {
    const ws = WebSocket.connect(url("/fragmented"));
    assert(text(ws) == "one two \u20ac three", "fragments");
    assert(text(ws) == "pong are you there", "pong");
    ws.close();

    const closed = WebSocket.connect(url("/server-close"));
    assert(text(closed) == "bye", "bye");
    assert(closed.receive() == null, "closed by the server");
    assert(!closed.isOpen, "closed");
    assert(closed.closeCode == 4001, "the server's code");
    assert(closed.closeReason == "all done", "the server's reason");
    assert(closed.receive() == null, "still closed");
    closed.close();

    const empty = WebSocket.connect(url("/server-close-empty"));
    assert(empty.receive() == null, "closed with no code");
    assert(empty.closeCode == 1005, "no code");

    const late = WebSocket.connect(url("/late"));
    late.close();
    assert(late.closeCode == 1000, "messages on their way are dropped");

    // lost, not closed: an Error, not null
    const dropped = WebSocket.connect(url("/drop"));
    assert(text(dropped) == "one", "one");
    let failed = false;
    try {
        dropped.receive();
    } catch (e: Error) {
        failed = true;
    }
    assert(failed, "a lost connection");
    assert(!dropped.isOpen, "lost");
    assert(dropped.closeCode == 1006, "lost: 1006");

    const bad = WebSocket.connect(url("/bad-utf8"));
    failed = false;
    try {
        bad.receive();
    } catch (e: Error) {
        failed = true;
    }
    assert(failed, "text that is not UTF-8");
    bad.close();
}

function closeArguments() {
    const ws = WebSocket.connect(url("/echo"));
    let failed = 0;
    try {
        ws.close(1001);
    } catch (e: Error) {
        failed++;
    }
    try {
        ws.close(1000, "x".repeat(124));
    } catch (e: Error) {
        failed++;
    }
    assert(failed == 2, "a code that is not the program's to give, and too long a reason");
    assert(ws.isOpen, "still open");
    ws.close(1000, "x".repeat(123));
}

function disposed() {
    {
        using ws = WebSocket.connect(url("/echo"));
        ws.send("scoped");
        assert(text(ws) == "scoped", "scoped");
    }

    const last = WebSocket.connect(url("/last-close"));
    assert(text(last) == "1000 ", "closed at the end of its scope");
    last.close();
}

function main() {
    echo();
    handshake();
    serverSide();
    closeArguments();
    disposed();
    console.log("ALL DONE");
}
