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

// makes garbage, for as long as the others need
function litter(milliseconds: number): int {
    const start = performance.now();
    let count = 0;
    while (performance.now() - start < milliseconds) {
        const pieces: string[] = [];
        for (let i = 0; i < 20000; i++) {
            pieces.push(`piece ${i}`);
        }

        count += pieces.length > 0 ? 1 : 0;
    }

    return count;
}

function many(): int {
    let good = 0;
    for (let i = 0; i < 100; i++) {
        const r = process.platform() == "win32" ? child_process.spawnSync("whoami") : child_process.spawnSync("echo", ["hi"]);
        if (r.status == 0 && r.stdout().length > 0) {
            good++;
        }
    }

    return good;
}

function main() {
    // while the collector stops the threads: fork must not wait for it for ever
    const garbage = Thread.spawn(() => litter(3000));
    const e = Thread.spawn(() => many());
    const f = Thread.spawn(() => many());
    assert(e.join() == 100 && f.join() == 100, "programs started while memory is collected");
    assert(garbage.join() > 0, "with much of it");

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
