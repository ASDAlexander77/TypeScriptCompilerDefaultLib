// websocket server: only for the python that comes with it, which runs scripts/spawn_test_child.py

function child(args: string[], options?: SpawnOptions) {
    const all = [process.cwd() + "/scripts/spawn_test_child.py"];
    for (const a of args) {
        all.push(a);
    }

    return child_process.spawn(process.platform() == "win32" ? "python" : "python3", all, options);
}

function since(start: number) {
    return performance.now() - start;
}

function testReads() {
    using p = child(["slow", "4", "3"]);
    // python itself takes a while to start on a busy computer
    const first = p.read();
    assert(first != undefined && first.length == 2, "what there is, before the line is whole");

    using q = child(["slow", "4", "3"]);
    let start = performance.now();
    assert(q.readLine(300) == undefined && !q.stdoutEnded, "no line in time, and no end");
    assert(since(start) >= 290 && since(start) < 10000, "when it should");
    assert(q.readLine(0) == undefined && q.readLine(-5) == undefined, "none that is there already");
    assert(q.readErrorLine(100) == undefined && !q.stderrEnded, "nor on stderr");
    assert(q.readLine(60000) == "half", "the half line was kept");
    assert(q.running && !q.wait(200), "it still runs");
    assert(q.wait(60000) && q.status == 0, "and ends in time");
    assert(q.readLine(0) == undefined && q.stdoutEnded, "the end is an end with a time too");
}

// The times are for python to start on a busy computer; the programs run side by side, so the test does not take all of them.
function testRun() {
    const start = performance.now();
    using p = child(["sleep", "60"], { timeout: 10000 });
    using q = child(["sleep", "60"], { timeout: 11000 });
    using r = child(["sleep", "60"], { timeout: 12000 });
    using s = child(["exit", "5"], { timeout: 10000 });
    using t = child(["leave", "40"], { timeout: 13000 });

    assert(t.wait() && t.status == 0 && since(start) < 12900, "wait is for the program only, not for one it left behind");
    assert(p.readLine() == "before", "the run's time ends a read, with what there was");
    assert(since(start) >= 9900 && since(start) < 30000, "when it should");
    assert(p.timedOut && !p.running && p.status == -1, "it was killed");
    assert(p.signal == (process.platform() == "win32" ? "" : "SIGKILL"), "by a signal");
    assert(p.readLine() == undefined && p.stdoutEnded && p.wait(), "and all is over");

    // more than a pipe takes, to a program that never reads
    const bytes: u8[] = [];
    bytes.length = 1048576;
    let message = "";
    try {
        q.write(new Uint8Array(bytes));
    } catch (e: Error) {
        message = e.message;
    }
    assert(message.startsWith("ETIMEDOUT") && q.timedOut, "a write nobody reads");
    assert(since(start) < 31000, "does not hold the call");

    assert(r.wait() && r.timedOut && since(start) < 32000, "nor does wait");

    // ended in time, and asked about later
    assert(s.readLine() == "out" && s.readErrorLine() == "err", "its output is there");
    assert(s.wait() && s.status == 5 && !s.timedOut, "its time was not up");

    assert(t.readLine() == "left" && t.timedOut && since(start) < 33000, "a program left behind holds a read for the time");
}

function testUsing() {
    const start = performance.now();
    let pid = 0;
    {
        using p = child(["sleep", "30"]);
        pid = p.pid;
        assert(p.running, "it runs in the block");
    }
    assert(pid > 0 && since(start) < 15000, "and the block does not wait for it");
}

function main() {
    testReads();
    testRun();
    testUsing();
    console.log("ALL DONE");
}
