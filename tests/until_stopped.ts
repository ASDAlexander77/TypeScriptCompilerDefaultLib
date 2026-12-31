// asks the program to stop, as Ctrl+C does, in a moment
function stopSoon(milliseconds = 150) {
    return Thread.spawn(() => {
        sleep(milliseconds);
        tslang_stop_request();
        return 0;
    });
}

// The function waits for 20 seconds: whether a stop ended it, and long before. A busy computer may take its time.
function ends(name: string, run: () => void) {
    const stopper = stopSoon();
    const start = performance.now();
    const stopped = process.untilStopped(run);
    const took = performance.now() - start;
    stopper.join();
    assert(stopped, name + ": it was stopped");
    assert(took >= 90 && took < 10000, `${name}: at once, and not after ${took} ms`);
}

class Room {
    left = 0;
    [Symbol.dispose]() { this.left++; }
}

function testPlain() {
    let count = 0;
    assert(!process.untilStopped(() => { count++; }), "one that ends by itself");
    assert(count == 1 && !process.stopping(), "it ran once");

    let message = "";
    try {
        process.untilStopped(() => { throw new Error("its own"); });
    } catch (e: Error) {
        message = e.message;
    }

    assert(message == "its own", "its errors go on");
    // and it is over then: this waits as always
    sleep(120);
    assert(!process.untilStopped(() => { sleep(120); }), "a wait that nothing stops");
}

function testWhatEnds() {
    let reached = false;
    let cleaned = false;
    ends("sleep", () => {
        try {
            sleep(20000);
            reached = true;
        } finally {
            // one wait is ended, and not each from then on
            const start = performance.now();
            sleep(100);
            cleaned = performance.now() - start >= 90 && process.stopping();
        }
    });
    assert(!reached && cleaned, "what follows is not run, what cleans up is, and may wait");
    assert(!process.stopping(), "over once untilStopped is");

    const room = new Room();
    ends("a loop", () => {
        using r = new Room();
        room.left = 5;
        while (true) {
            sleep(1);
        }
    });
    assert(room.left == 5, "a loop of short waits");

    // no wait at all
    ends("a calculation", () => {
        let n = 0;
        while (!process.stopping()) {
            n++;
        }
    });

    let caught = "";
    ends("within another", () => {
        process.untilStopped(() => { sleep(20000); });
        caught = "went on";
    });
    assert(caught == "", "the outer one is stopped");

    let kind = "";
    ends("a catch of its own", () => {
        try {
            sleep(20000);
        } catch (e: StopError) {
            kind = e.message;
        }
    });
    assert(kind == "The program was stopped", "it is a StopError");
}

function testThreads() {
    // the others wait on
    const other = Thread.spawn(() => {
        const start = performance.now();
        sleep(500);
        return performance.now() - start >= 490 ? 1 : 0;
    });
    ends("not the others", () => { sleep(20000); });
    assert(other.join() == 1, "another thread's wait is not ended");

    let refused = 0;
    process.untilStopped(() => {
        const second = Thread.spawn(() => {
            try {
                process.untilStopped(() => { sleep(1); });
            } catch (e: Error) {
                return 1;
            }

            return 0;
        });
        refused = second.join();
    });
    assert(refused == 1, "one thread at a time");
}

function testWorker() {
    const worker = new Worker<int, int>((self) => {
        self.onmessage = (e) => { self.postMessage(e.data + 1); };
    });
    worker.postMessage(1);
    let answer = 0;
    ends("Worker.receive", () => {
        const first = worker.receive();
        answer = first == undefined ? 0 : first.data;
        worker.receive();
        answer = 0;
    });
    assert(answer == 2, "a message that comes is given, the next is waited for");
    ends("Worker.receive with a time", () => { worker.receive(20000); });
    ends("Worker.dispatch", () => { worker.dispatch(20000); });
    worker.terminate();
}

function testWatch() {
    const dir = `until_stopped_${process.pid()}`;
    fs.mkdirSync(dir, { recursive: true });
    ends("fs.watch", () => {
        using watcher = fs.watch(dir);
        watcher.changes();
    });
    fs.rmdirSync(dir);
}

function testPrograms() {
    const windows = process.platform() == "win32";
    // ends by itself after 20 seconds
    const command = windows ? "ping" : "sleep";
    const args = windows ? ["-n", "20", "127.0.0.1"] : ["20"];
    const child = child_process.spawn(command, args);
    ends("ChildProcess.wait", () => { child.wait(); });
    assert(child.running, "the program is not ended by it");
    if (!windows) {
        ends("ChildProcess.readLine", () => { child.readLine(); });
    }

    child.close();

    // it has two seconds to end by itself
    ends("spawnSync", () => { child_process.spawnSync(command, args); });
    // one that ends in that time
    let after = false;
    ends("spawnSync of a short one", () => {
        child_process.spawnSync(command, windows ? ["-n", "2", "127.0.0.1"] : ["1"]);
        after = true;
    });
    assert(!after, "a stop all the same");
}

function testServer() {
    const done = new Shared(new Int32Array(1));
    const slow = new Shared(new http.Server((request) => {
        while (Atomics.load(done.value, 0) == 0) {
            sleep(20);
        }

        return new Response(200, new Headers(), "late");
    }, { threads: 2 }));
    const running = Thread.spawn((): int => { slow.value.run(); return 0; });
    const url = `http://127.0.0.1:${slow.value.port}/`;
    ends("fetch", () => { fetch(url); });
    ends("WebSocket.connect", () => { WebSocket.connect(url.replace("http", "ws")); });
    Atomics.store(done.value, 0, 1);
    slow.value.close();
    running.join();

    for (const threads of [1, 3]) {
        let returned = false;
        ends(`http.Server.run on ${threads}`, () => {
            const server = new http.Server((request) => new Response(200, new Headers(), "a"), { threads: threads });
            server.run();
            returned = true;
        });
        assert(returned, "run returns, and what follows it is run");
    }

    // a handler that is at it is left alone, whatever it waits for
    let answer = "";
    const server = new http.Server((request) => {
        sleep(500);
        return new Response(200, new Headers(), "whole");
    });
    const port = server.port;
    const asked = Thread.spawn(() => fetch(`http://127.0.0.1:${port}/`).text());
    ends("http.Server.run with a request", () => { server.run(); });
    assert(asked.join() == "whole", "its answer is sent");
}

function stoppedBy(signal: string) {
    const line = `sleep 0.2; kill -${signal} ${process.pid()}`;
    return process.untilStopped(() => {
        using killer = child_process.spawn("sh", ["-c", line]);
        sleep(20000);
    });
}

// a real signal; on Windows one goes to every program of the console
function testSignal() {
    if (process.platform() == "win32") {
        return;
    }

    assert(stoppedBy("TERM"), "SIGTERM");
    assert(stoppedBy("HUP"), "SIGHUP");

    // SIGTERM is passed on to the program that spawnSync runs
    const file = `until_stopped_${process.pid()}.txt`;
    const start = performance.now();
    const stopped = process.untilStopped(() => {
        child_process.spawnSync("sh", ["-c", `trap 'echo told > ${file}; exit 3' TERM; kill -TERM ${process.pid()}; while true; do sleep 0.05; done`]);
    });
    assert(stopped && performance.now() - start < 10000, "it ended by itself");
    assert(fs.readTextFileSync(file) == "told\n", "as it was told to");
    fs.rmSync(file);
}

function main() {
    testPlain();
    testWhatEnds();
    testThreads();
    testWorker();
    testWatch();
    testPrograms();
    testServer();
    testSignal();
    console.log("ALL DONE");
}
