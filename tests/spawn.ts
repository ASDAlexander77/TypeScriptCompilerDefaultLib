// websocket server: only for the python that comes with it, which runs scripts/spawn_test_child.py

function child(args: string[], options?: SpawnOptions) {
    const all = [process.cwd() + "/scripts/spawn_test_child.py"];
    for (const a of args) {
        all.push(a);
    }

    return child_process.spawn(process.platform() == "win32" ? "python" : "python3", all, options);
}

function errorOf(f: () => void) {
    try {
        f();
    } catch (e: Error) {
        return e.message;
    }

    return "";
}

function testConversation() {
    using p = child(["answer"]);
    assert(p.pid > 0 && p.running && p.status == -1, "it runs");
    for (let i = 0; i < 50; i++) {
        p.writeText(`line ${i}\n`);
        assert(p.readLine() == `got line ${i}`, "an answer to each line");
    }

    p.writeText("é");
    p.writeText("€\n");
    assert(p.readLine() == "got é€", "a line written in parts");
    assert(p.readErrorLine() == "note line 0", "stderr apart, kept meanwhile");
    assert(!p.stdoutEnded, "and not at an end");
    p.closeStdin();
    assert(p.readLine() == "bye", "a last line without an end");
    assert(p.readLine() == undefined && p.stdoutEnded, "the end");
    assert(p.readLine() == undefined, "and again");
    assert(p.wait() && !p.running && p.status == 3 && p.signal == "" && !p.timedOut, "how it ended");
    let notes = 0;
    while (p.readErrorLine() != undefined) {
        notes++;
    }
    assert(notes == 50 && p.stderrEnded, "stderr can be read after the end");
}

function testLines() {
    using p = child(["lines"]);
    assert(p.wait() && p.status == 0, "more than a pipe holds does not stop wait");
    assert(p.readLine() == "a", "a line that ends with \\r\\n");
    const empty = p.readLine();
    assert(empty != undefined && empty == "", "an empty line is no end");
    assert(p.readLine() == "b\rc", "a \\r inside of a line");
    const long = p.readLine();
    assert(long != undefined && long.length == 200000, "a long line");
    assert(p.readLine() == "last" && p.readLine() == undefined, "the last one");
}

// both ways at once, each far more than a pipe holds
function testBytes() {
    using p = child(["cat"]);
    const size = 1048576;
    const bytes: u8[] = [];
    for (let i = 0; i < size; i++) {
        bytes.push(<u8>(i % 251));
    }

    const sent = new Uint8Array(bytes);
    for (let i = 0; i < 4; i++) {
        p.write(sent);
    }

    p.closeStdin();
    let total = 0;
    let same = true;
    while (true) {
        const part = p.read();
        if (part == undefined) {
            break;
        }

        for (let i = 0; i < part.length; i++) {
            if (part[i] != <u8>(((total + i) % size) % 251)) {
                same = false;
            }
        }

        total += part.length;
    }

    assert(total == 4 * size && same, "4 MB written, then read");
    assert(p.wait() && p.status == 0, "and it ends well");
    p.write(new Uint8Array(0));
}

function testFlood() {
    using p = child(["flood", "2048"]);
    let total = 0;
    while (true) {
        const part = p.readError();
        if (part == undefined) {
            break;
        }

        total += part.length;
    }

    assert(total == 2097152, "all of stderr, and stdout does not stop it");
    const out = p.read();
    assert(out != undefined && out.length > 0, "stdout is there");
}

function testStderr() {
    using p = child(["turns", "20"], { stderr: "stdout" });
    let good = 0;
    for (let i = 0; i < 20; i++) {
        if (p.readLine() == `out ${i}` && p.readLine() == `err ${i}`) {
            good++;
        }
    }

    assert(good == 20 && p.readLine() == undefined, "both in one stream, in order");
    assert(p.stderrEnded && p.readErrorLine() == undefined, "and none apart");

    // programs that write nothing to stderr: what this one has there fails the test
    using q = child(["cwd"], { stderr: "inherit", cwd: "scripts" });
    assert(q.readLine() == "scripts", "stdout is read");
    assert(q.readErrorLine() == undefined && q.stderrEnded, "stderr is this program's");

    using r = child(["cwd"], { stdio: "inherit" });
    assert(r.readLine() == undefined && r.stdoutEnded, "inherit gives nothing to read");
    assert(r.wait() && r.status == 0, "but its end");

    using s = child(["turns", "1"], { stdio: "inherit", stderr: "pipe" });
    assert(s.readErrorLine() == "err 0", "only stderr");

    using t = child(["turns", "1"], { stdio: "inherit", stderr: "stdout" });
    assert(t.wait() && t.status == 0, "stderr to this program's stdout");
}

function testEnd() {
    using p = child(["sleep", "30"]);
    assert(p.kill(), "a program that runs is killed");
    assert(p.wait() && p.status == -1, "and has no status");
    assert(p.signal == (process.platform() == "win32" ? "" : "SIGTERM"), "but a signal");
    assert(!p.kill() && !p.timedOut, "a second time there is none to kill");
    assert(errorOf(() => { p.kill("SIGNOTHING"); }).includes("SIGNOTHING"), "a signal that is none");

    const q = child(["sleep", "30"]);
    const pid = q.pid;
    q.close();
    q.close();
    assert(!q.running && q.status == -1 && q.pid == pid && q.wait(), "closed");
    assert(q.signal == (process.platform() == "win32" ? "" : "SIGKILL"), "which kills it");
    assert(q.stdoutEnded && q.stderrEnded && !q.kill(), "with nothing left");
    q.closeStdin();
    const message = errorOf(() => { q.readLine(); });
    assert(message.startsWith("EBADF") && message.includes("read"), "no read after close");
    assert(errorOf(() => { q.writeText("a"); }).startsWith("EBADF"), "and no write");

    const r = child(["exit", "5"]);
    assert(r.wait(), "a program that ends by itself");
    r.close();
    assert(r.status == 5 && r.signal == "", "its status is there after close");
}

function testDeaf() {
    using p = child(["deaf", "20"]);
    assert(p.readLine() == "deaf", "a program that closes its stdin");
    const bytes: u8[] = [];
    bytes.length = 1048576;
    const message = errorOf(() => { p.write(new Uint8Array(bytes)); });
    assert(message.startsWith("EPIPE") && message.includes("write"), "takes nothing");
    assert(p.running, "and still runs");

    using q = child(["answer"]);
    q.closeStdin();
    assert(errorOf(() => { q.writeText("a"); }).startsWith("EPIPE"), "nothing after closeStdin");
}

function testNotStarted() {
    const message = errorOf(() => { child_process.spawn("tslang-no-such-program"); });
    assert(message.startsWith("ENOENT") && message.endsWith("spawn 'tslang-no-such-program'"), "no such program");
    assert(errorOf(() => { child(["exit", "0"], { cwd: "no such dir" }); }).startsWith("ENOENT"), "no such directory");
    assert(errorOf(() => { child(["exit", "0"], { stdio: "nothing" }); }).includes("nothing"), "an unknown stdio");
    assert(errorOf(() => { child(["exit", "0"], { stderr: "nowhere" }); }).includes("nowhere"), "an unknown stderr");
    assert(errorOf(() => { child(["exit", "0"], { timeout: 0 }); }).includes("timeout"), "a timeout that is none");
    const bad: [string, string][] = [["A=B", "x"]];
    assert(errorOf(() => { child(["exit", "0"], { env: bad }); }).includes("A=B"), "a name with =");
}

function testPlace() {
    using p = child(["cwd"], { cwd: "scripts" });
    assert(p.readLine() == "scripts", "its directory");
    const only: [string, string][] = [["TSLANG_TEST_OTHER", "a=b"]];
    using q = child(["env", "TSLANG_TEST_OTHER"], { env: only });
    assert(q.readLine() == "a=b", "its environment");
}

function talk(name: string) {
    using p = child(["answer"]);
    let good = 0;
    for (let i = 0; i < 200; i++) {
        p.writeText(`${name} ${i}\n`);
        if (p.readLine() == `got ${name} ${i}`) {
            good++;
        }
    }

    return good;
}

function testThreads() {
    const a = Thread.spawn(() => talk("a"));
    const b = Thread.spawn(() => talk("b"));
    const c = Thread.spawn(() => talk("c"));
    assert(a.join() == 200 && b.join() == 200 && c.join() == 200, "a program for each thread");
}

function main() {
    testConversation();
    testLines();
    testBytes();
    testFlood();
    testStderr();
    testEnd();
    testDeaf();
    testNotStarted();
    testPlace();
    testThreads();
    console.log("ALL DONE");
}
