// websocket server: only for the python that comes with it, which runs scripts/spawn_test_child.py

// Programs started at the same time, each with its own pipes: were one to have another's, its input or output would not
// end before the other program did.
function echo(text: string): string {
    return child_process.spawnSync(process.platform() == "win32" ? "python" : "python3",
        [process.cwd() + "/scripts/spawn_test_child.py", "cat"], { input: text, timeout: 60000 }).stdout();
}

function run(name: string): int {
    let good = 0;
    for (let i = 0; i < 5; i++) {
        const text = `${name} ${i}`;
        if (echo(text) == text) {
            good++;
        }
    }

    return good;
}

function main() {
    const a = Thread.spawn(() => run("a"));
    const b = Thread.spawn(() => run("b"));
    const c = Thread.spawn(() => run("c"));
    const d = Thread.spawn(() => run("d"));
    assert(a.join() == 5 && b.join() == 5 && c.join() == 5 && d.join() == 5, "each has its own output");

    // a long one does not hold the short ones
    const long = Thread.spawn(() => child_process.spawnSync(process.platform() == "win32" ? "python" : "python3",
        [process.cwd() + "/scripts/spawn_test_child.py", "sleep", "20"], { timeout: 12000 }).timedOut);
    sleep(500);
    const start = performance.now();
    assert(echo("short") == "short", "a short one beside it");
    const took = performance.now() - start;
    assert(long.join(), "the long one ran out of time");
    assert(took < 10000, "and did not hold it");
    console.log("ALL DONE");
}
