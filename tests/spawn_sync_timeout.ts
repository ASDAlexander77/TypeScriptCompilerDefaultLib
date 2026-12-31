// websocket server: only for the python that comes with it, which runs scripts/spawn_test_child.py

function child(args: string[], options?: SpawnSyncOptions, input?: Uint8Array): SpawnSyncResult {
    const all: string[] = [process.cwd() + "/scripts/spawn_test_child.py"];
    for (const a of args) {
        all.push(a);
    }

    return child_process.spawnSync(process.platform() == "win32" ? "python" : "python3", all, options, input);
}

function rejects(timeout: number): boolean {
    try {
        child(["exit", "0"], { timeout: timeout });
    } catch (e: Error) {
        return e.message.includes("timeout");
    }

    return false;
}

function main() {
    // python itself takes a while to start on a busy computer
    let start = performance.now();
    const r = child(["sleep", "30"], { timeout: 3000 });
    let took = performance.now() - start;
    assert(r.timedOut && r.status == -1, "the time ran out");
    assert(r.stdout() == "before", "with the output so far");
    assert(took >= 2900 && took < 15000, "when it should");
    assert(r.signal == (process.platform() == "win32" ? "" : "SIGKILL"), "killed");

    start = performance.now();
    const left = child(["leave", "20"], { timeout: 3000 });
    took = performance.now() - start;
    assert(left.timedOut && left.stdout() == "left", "a program left behind holds the output");
    assert(took < 15000, "and does not hold the call");

    // more than a pipe takes, to a program that never reads
    const bytes: u8[] = [];
    bytes.length = 1048576;
    start = performance.now();
    assert(child(["sleep", "30"], { timeout: 2000 }, new Uint8Array(bytes)).timedOut, "input nobody reads");
    assert(performance.now() - start < 15000, "does not hold the call");

    assert(child(["closed", "30"], { timeout: 3000 }).timedOut, "output closed, and still running");

    const well = child(["exit", "5"], { timeout: 60000 });
    assert(!well.timedOut && well.status == 5, "in time");

    assert(rejects(0) && rejects(-1) && rejects(NaN), "a timeout that is none");
    console.log("ALL DONE");
}
