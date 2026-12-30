// websocket server: scripts/websocket_test_server.py, for its plain HTTP paths

function url(path: string): string {
    return process.getEnv("TSLANG_TEST_WEBSOCKET").replace("ws:", "http:") + "/http/" + path;
}

function main() {
    const slow = url("idle?1");
    const quick = url("bytes");

    // the example of docs/fetch.md: each fetch blocks its own thread only
    const start = performance.now();
    const a = Thread.spawn(() => fetch(slow, { timeout: 20000 }));
    const b = Thread.spawn(() => fetch(slow, { timeout: 20000 }));
    const c = Thread.spawn(() => fetch(slow, { timeout: 20000 }));
    const d = Thread.spawn(() => fetch(quick, { headers: [["X-One", "1"]] }));
    assert(a.join().text() == "GET none ", "the first");
    assert(b.join().ok, "the second");
    assert(c.join().ok, "the third");
    assert(d.join().bytes().length == 256000, "a response's bytes from another thread");
    // one after another it is 3 seconds and more
    assert(performance.now() - start < 2700, "side by side");

    // what a fetch throws comes out of join
    const late = Thread.spawn(() => fetch(slow, { timeout: 100 }));
    let message = "";
    try {
        late.join();
    } catch (e: Error) {
        message = e.message;
    }

    assert(message == "fetch timed out", "an error of the thread");

    console.log("ALL DONE");
}
