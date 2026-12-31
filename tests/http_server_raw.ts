// websocket server: that one is not used, but it says there is a Python, which scripts/http_server_client.py needs

function large(): Uint8Array {
    const bytes = new Uint8Array(5000000);
    bytes.fill(122);
    return bytes;
}

function answer(request: http.Request): Response {
    if (request.url == "/headers") {
        return new Response(200, new Headers([["Content-Length", "99"], ["Transfer-Encoding", "chunked"], ["Connection", "keep-alive"], ["X-Kept", "yes"]]), "four");
    }

    if (request.url == "/nocontent") {
        return new Response(204, new Headers(), "not sent");
    }

    if (request.url == "/throw") {
        throw new RangeError("a secret");
    }

    if (request.url == "/split") {
        return new Response(200, new Headers([["X-Test", "a\r\ninjected: b"]]), "");
    }

    if (request.url == "/status") {
        return new Response(99, new Headers(), "");
    }

    if (request.url == "/large") {
        return new Response(200, new Headers(), large());
    }

    const test = request.headers.has("X-Test") ? `${request.headers.get("X-Test")}` : "";
    return new Response(200, new Headers(), request.method + " " + request.url + " " + test + " " + request.text());
}

function check(threads: int) {
    const server = new http.Server(answer, { threads: threads, maxBody: 1000, timeout: 1500 });
    // not on stderr, where the runner takes it for a failure
    const thrown = new Shared(new MessageQueue<string>());
    server.onerror = (e: ErrorEvent) => {
        thrown.value.push(e.message + "");
    };
    const port = server.port;
    const self = <Opaque>server;
    const running = Thread.spawn((): int => {
        (<http.Server>self).run();
        return 0;
    });

    const python = process.platform() == "win32" ? "python" : "python3";
    const client = child_process.spawnSync(python, ["scripts/http_server_client.py", `${port}`], { timeout: 80000 });
    server.close();
    running.join();
    console.log(`${threads}: ${client.stdout().trim()} ${client.stderr().trim()}`);
    assert(client.status == 0, "the client's checks");
    assert(thrown.value.take(0) == "a secret", "what the handler threw");
    assert(thrown.value.take(0) == "A header has a line break in it", "a header");
    assert(thrown.value.take(0) == "99 is no status of an answer", "a status");
    assert(thrown.value.take(0) == undefined, "no more");
}

function main() {
    check(1);
    check(4);
    console.log("ALL DONE");
}
