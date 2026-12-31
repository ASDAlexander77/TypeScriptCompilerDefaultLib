// http.Server with fetch as its client: both ways, what it is given wrong, close, and several handlers at once.
// What fetch would not send: http_server_raw.ts.

class Holder {
    server: Opaque;
}

function start(server: Opaque): ThreadHandle<int> {
    return Thread.spawn((): int => {
        (<http.Server>server).run();
        return 0;
    });
}

function both() {
    const greeting = "hello" + ", ";
    const server = new http.Server((request) => {
        if (request.url == "/json") {
            return new Response(201, new Headers([["Content-Type", "application/json"]]), `{"sum":${request.json().get("a").asNumber() + 1}}`);
        }

        if (request.url == "/bytes") {
            return new Response(200, new Headers(), request.bytes());
        }

        return new Response(200, new Headers([["X-Method", request.method]]), greeting + request.url);
    });
    assert(server.port > 0, "a free port");
    const running = start(<Opaque>server);
    const base = `http://127.0.0.1:${server.port}`;

    const page = fetch(base + "/page?a=1", { timeout: 20000 });
    assert(page.status == 200 && page.text() == "hello, /page?a=1", "a page");
    assert(page.headers.get("x-method") == "GET", "a header");

    const json = fetch(base + "/json", { method: "POST", body: '{"a":41}', timeout: 20000 });
    assert(json.status == 201 && json.text() == '{"sum":42}', "JSON");

    // every byte, a 0 too, and more than one piece of them
    const sent = crypto.randomBytes(300000);
    sent[5] = 0;
    const echoed = fetch(base + "/bytes", { method: "PUT", timeout: 20000 }, sent).bytes();
    assert(echoed.length == sent.length && crypto.timingSafeEqual(echoed, sent), "bytes");

    server.close();
    running.join();

    // closed again, and run again: nothing
    server.close();
    server.run();
    let refused = false;
    try {
        fetch(base + "/", { timeout: 20000 });
    } catch (e: Error) {
        refused = true;
    }

    assert(refused, "nobody listens any more");

    // the port is free again
    const again = new http.Server((request) => new Response(200, new Headers(), ""), { port: server.port });
    assert(again.port == server.port, "the same port");
    again.close();
}

function closing() {
    // a handler can close the server it is of, and is still answered
    const holder = new Shared(new Holder());
    const server = new http.Server((request) => {
        (<http.Server>holder.value.server).close();
        return new Response(200, new Headers(), "last");
    });
    holder.value.server = <Opaque>server;
    const running = start(<Opaque>server);
    assert(fetch(`http://127.0.0.1:${server.port}/`, { timeout: 20000 }).text() == "last", "answered");
    running.join();
}

function several() {
    // two handlers at once: each waits until the other has come
    const met = new Shared(new Int32Array([0]));
    const server = new http.Server((request) => {
        Atomics.add(met.value, 0, 1);
        for (let i = 0; i < 1000 && Atomics.load(met.value, 0) < 2; i++) {
            sleep(10);
        }

        return new Response(200, new Headers(), Atomics.load(met.value, 0) >= 2 ? "met" : "alone");
    }, { threads: 3 });
    const running = start(<Opaque>server);
    const url = `http://127.0.0.1:${server.port}/`;
    const other = Thread.spawn((): string => fetch(url, { timeout: 20000 }).text());
    assert(fetch(url, { timeout: 20000 }).text() == "met", "one");
    assert(other.join() == "met", "the other");
    server.close();
    running.join();
}

function refused(options: http.ServerOptions, message: string) {
    let got = "";
    try {
        const server = new http.Server((request) => new Response(200, new Headers(), ""), options);
        server.close();
    } catch (e) {
        got = e instanceof Error ? (<Error>e).message + "" : "another";
    }

    assert(got == message, message);
}

function wrong() {
    refused({ port: 65536 }, "The port must be from 0 to 65535");
    refused({ threads: 0 }, "The server needs 1 thread or more");
    refused({ timeout: 0 }, "The timeout must be 1 millisecond or more");
    refused({ maxBody: -1 }, "maxBody must be 0 or more");
    refused({ host: "203.0.113.1", port: 1 }, "Cannot listen on 203.0.113.1:1: no such address on this computer");
    const first = new http.Server((request) => new Response(200, new Headers(), ""));
    refused({ port: first.port }, `Cannot listen on 127.0.0.1:${first.port}: the port is in use`);
    first.close();
}

// A program's own Server and Request are its own.
class Server {
    constructor(public n: int) {}
}

class Request {
    constructor(public s: string) {}
}

function main() {
    both();
    closing();
    several();
    wrong();
    assert(new Server(3).n == 3 && new Request("a").s == "a", "own names");
    console.log("ALL DONE");
}
