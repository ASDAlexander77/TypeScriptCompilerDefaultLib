// websocket server: only for the python that comes with it, which runs scripts/spawn_test_child.py

function python(): string {
    return process.platform() == "win32" ? "python" : "python3";
}

function child(args: string[], options?: SpawnSyncOptions, input?: Uint8Array): SpawnSyncResult {
    const all: string[] = [process.cwd() + "/scripts/spawn_test_child.py"];
    for (const a of args) {
        all.push(a);
    }

    return child_process.spawnSync(python(), all, options, input);
}

function errorOf(f: () => void): string {
    try {
        f();
    } catch (e: Error) {
        return e.message;
    }

    return "";
}

function testArguments() {
    const args = ["args", "", "a b", "\"", "a\"b c", "\\", "a\\", "a b\\", "a b\\\\", "\\\"", "a\\\\\"b", "%PATH%", "$HOME", "*", "a&b|c>d^e",
        "é €", "-x", "\t", "'q'"];
    let expected = "";
    for (let i = 1; i < args.length; i++) {
        expected += "[" + args[i] + "]\n";
    }

    const r = child(args);
    assert(r.status == 0, "arguments: status");
    assert(r.stdout() == expected, "every argument arrives as it is");
    assert(child(["args"]).stdout() == "", "no arguments");
}

function testResult() {
    const r = child(["exit", "0"]);
    assert(r.status == 0 && r.signal == "" && !r.timedOut, "a program that ends well");
    assert(r.stdout() == "out" && r.stderr() == "err", "both streams, apart");
    assert(child(["exit", "3"]).status == 3, "its status");
    assert(child(["exit", "255"]).status == 255, "its largest status");
    // no name is asked of a program with only a name
    assert(child_process.spawnSync(python(), ["-c", "print(1)"]).stdout().startsWith("1"), "a name from the PATH");
}

function testInput() {
    assert(child(["cat"]).stdout() == "", "no input is an empty input");
    assert(child(["cat"], { input: "héllo" }).stdout() == "héllo", "text in");

    const bytes: u8[] = [];
    for (let i = 0; i < 4194304; i++) {
        bytes.push(<u8>(i % 251));
    }

    const sent = new Uint8Array(bytes);
    const back = child(["cat"], undefined, sent).stdoutBytes();
    assert(back.length == 4194304, "4 MB in and out at once");
    let same = true;
    for (let i = 0; i < back.length; i++) {
        if (back[i] != <u8>(i % 251)) {
            same = false;
        }
    }
    assert(same, "with every byte");

    const unread = child(["exit", "4"], undefined, sent);
    assert(unread.status == 4 && unread.stdout() == "out", "a program that does not read its input");
}

function testOutput() {
    const r = child(["flood", "2048"]);
    assert(r.stdoutBytes().length == 2097152 && r.stderrBytes().length == 2097152, "2 MB on each stream");
    assert(r.stdout().length == 2097152, "and as text");
    const closed = child(["closed", "0.3"]);
    assert(closed.status == 7 && closed.stdout() == "bye", "a program that closes its output and goes on");
}

function testDirectory() {
    assert(child(["cwd"], { cwd: "scripts" }).stdout() == "scripts", "its directory");
    assert(process.cwd() != "scripts", "and not this program's");
    const message = errorOf(() => { child(["cwd"], { cwd: "no such dir" }); });
    assert(message.startsWith("ENOENT") && message.endsWith("chdir 'no such dir'"), "a directory that is not there");
}

function testEnvironment() {
    process.setEnv("TSLANG_TEST_SPAWN", "mine é");
    assert(child(["env", "TSLANG_TEST_SPAWN"]).stdout() == "mine é", "inherits the environment");
    const vars = process.env();
    const more: [string, string] = ["TSLANG_TEST_SPAWN", "yours €"];
    vars.push(more);
    assert(child(["env", "TSLANG_TEST_SPAWN"], { env: vars }).stdout() == "yours €", "the last of a name counts");
    const only: [string, string][] = [["TSLANG_TEST_OTHER", "a=b"]];
    assert(child(["env", "TSLANG_TEST_SPAWN"], { env: only }).stdout() == "(none)", "env is all of it");
    assert(child(["env", "TSLANG_TEST_OTHER"], { env: only }).stdout() == "a=b", "with what it gives");
    const bad: [string, string][] = [["A=B", "x"]];
    assert(errorOf(() => { child(["exit", "0"], { env: bad }); }).includes("A=B"), "a name with =");
    const nowhere: [string, string][] = [["PATH", process.cwd() + "/no such dir"]];
    assert(errorOf(() => { child(["exit", "0"], { env: nowhere }); }).startsWith("ENOENT"), "the PATH of env is searched");
}

function testNotStarted() {
    const message = errorOf(() => { child_process.spawnSync("tslang-no-such-program"); });
    assert(message.startsWith("ENOENT") && message.endsWith("spawn 'tslang-no-such-program'"), "no such program");
    assert(errorOf(() => { child_process.spawnSync("./no/such"); }).startsWith("ENOENT"), "no such path");
    assert(errorOf(() => { child_process.spawnSync(""); }).startsWith("ENOENT"), "no name");
    assert(errorOf(() => { child_process.spawnSync("scripts/"); }) != "", "a directory");
    assert(errorOf(() => { child(["cat"], { input: "a" }, new Uint8Array([1])); }).includes("two inputs"), "two inputs");
    assert(errorOf(() => { child(["cat"], { stdio: "nothing" }); }).includes("nothing"), "an unknown stdio");
}

function testInherit() {
    const r = child(["cat"], { stdio: "inherit", input: "from the child\n" });
    assert(r.status == 0 && r.stdoutBytes().length == 0, "inherit captures nothing");
}

function testBatch() {
    const dir = `spawn_sync_test_${process.pid()}`;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir);
    fs.writeTextFileSync(dir + "/batch.cmd", "@echo ran\r\n");
    for (const name of [dir + "/batch.cmd", dir + "/batch", dir + "/batch.cmd.", dir + "/batch.CMD ", dir + "\\batch.cmd"]) {
        assert(errorOf(() => { child_process.spawnSync(name, ["a"]); }).includes("batch file"), "a batch file");
    }

    const path: [string, string][] = [["PATH", process.cwd() + "\\" + dir]];
    assert(errorOf(() => { child_process.spawnSync("batch", [], { env: path }); }).includes("batch file"), "from the PATH");
    assert(child_process.spawnSync("cmd", ["/c", dir + "\\batch.cmd"]).stdout().startsWith("ran"), "through cmd");

    // the current directory is not searched
    fs.copyFileSync(process.getEnv("SystemRoot") + "\\System32\\whoami.exe", dir + "/tslang_here.exe");
    const start = process.cwd();
    process.chdir(dir);
    const message = errorOf(() => { child_process.spawnSync("tslang_here"); });
    const found = child_process.spawnSync("./tslang_here").status;
    process.chdir(start);
    fs.rmSync(dir, { recursive: true, force: true });
    assert(message.startsWith("ENOENT"), "a program only in the current directory");
    assert(found == 0, "but by its path");
}

// a PATH with a directory that is not one, and a file that may not be run
function testPath() {
    const dir = `spawn_sync_test_${process.pid()}`;
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir);
    fs.writeTextFileSync(dir + "/tslang_here", "#!/bin/sh\necho ran $1\n");
    const path: [string, string][] = [["PATH", `${process.cwd()}/${dir}/tslang_here:${process.cwd()}/${dir}:/usr/bin:/bin`]];
    // a local of its own: own does not move `path` into a literal that is an argument
    const options: SpawnSyncOptions = { env: path };
    let message = "";
    try {
        child_process.spawnSync("tslang_here", [], options);
    } catch (e: Error) {
        message = e.message;
    }

    child_process.spawnSync("chmod", ["+x", dir + "/tslang_here"]);
    const text = child_process.spawnSync("tslang_here", ["a b"], options).stdout();
    const relative = child_process.spawnSync("./tslang_here", ["c"], { cwd: `./${dir}` }).stdout();
    fs.rmSync(dir, { recursive: true, force: true });
    assert(message.startsWith("EACCES"), "a file that may not be run");
    assert(text == "ran a b\n", "a script from the PATH");
    assert(relative == "ran c\n", "a path is from cwd");
}

function testSignal() {
    const r = child(["signal", "15"]);
    assert(r.status == -1 && r.signal == "SIGTERM" && !r.timedOut, "a program a signal ended");
}

function main() {
    testArguments();
    testResult();
    testInput();
    testOutput();
    testDirectory();
    testEnvironment();
    testNotStarted();
    testInherit();
    if (process.platform() == "win32") {
        testBatch();
    } else {
        testPath();
        testSignal();
    }

    console.log("ALL DONE");
}
