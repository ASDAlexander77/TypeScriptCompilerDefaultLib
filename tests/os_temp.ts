function errorOf(f: () => void) {
    try {
        f();
    } catch (e: Error) {
        return e.message;
    }

    return "";
}

function testSystem() {
    const windows = process.platform() == "win32";
    assert(os.EOL() == (windows ? "\r\n" : "\n"), "EOL");
    assert(os.availableParallelism() >= 1, "availableParallelism");
    const host = os.hostname();
    assert(host.length > 0 && host.trim() == host, "hostname");
    if (windows) {
        assert(host.toUpperCase().startsWith(process.getEnv("COMPUTERNAME").toUpperCase()), "the computer's name");
    }

    const variable = windows ? "USERPROFILE" : "HOME";
    const home = os.homedir();
    assert(path.isAbsolute(home) && fs.statSync(home).isDirectory, "homedir");
    process.setEnv(variable, "somewhere é");
    assert(os.homedir() == "somewhere é", "the variable counts");
    process.unsetEnv(variable);
    const known = os.homedir();
    assert(path.isAbsolute(known) && known != "somewhere é", "without it the system knows");
    process.setEnv(variable, home);
}

function testTmpdir() {
    const windows = process.platform() == "win32";
    const now = os.tmpdir();
    assert(path.isAbsolute(now) && fs.statSync(now).isDirectory, "tmpdir");
    const names = windows ? ["TEMP", "TMP"] : ["TMPDIR", "TMP", "TEMP"];
    const before: string[] = [];
    for (const name of names) {
        const value = process.getEnv(name);
        before.push(value == undefined ? "" : value + "");
        process.unsetEnv(name);
    }

    const none = os.tmpdir();
    assert(windows ? none.toLowerCase().endsWith("\\temp") : none == "/tmp" || none == "/data/local/tmp", "without a variable");
    for (let i = names.length - 1; i >= 0; i--) {
        process.setEnv(names[i], names[i] + "dir");
        assert(os.tmpdir() == names[i] + "dir", "the first of the variables counts");
    }

    const root = windows ? "C:\\" : "/";
    process.setEnv(names[0], root);
    assert(os.tmpdir() == root, "a root stays");
    process.setEnv(names[0], root + "a" + path.sep());
    assert(os.tmpdir() == root + "a", "no separator at the end");
    for (let i = 0; i < names.length; i++) {
        if (before[i].length > 0) {
            process.setEnv(names[i], before[i]);
        } else {
            process.unsetEnv(names[i]);
        }
    }

    assert(os.tmpdir() == now, "as before");
}

function testMkdtemp() {
    const prefix = path.join(os.tmpdir(), "tslang é ");
    const a = fs.mkdtempSync(prefix);
    const b = fs.mkdtempSync(prefix);
    assert(a.startsWith(prefix) && a.length == prefix.length + 6 && a != b, "a name of its own");
    assert(fs.statSync(a).isDirectory && fs.readdirSync(a).length == 0, "an empty directory");
    fs.rmdirSync(a);
    fs.rmdirSync(b);

    const here = fs.mkdtempSync("");
    assert(here.length == 6 && fs.statSync(here).isDirectory, "without a prefix, in the working directory");
    fs.rmdirSync(here);

    const message = errorOf(() => { fs.mkdtempSync("no such dir/a-"); });
    assert(message.startsWith("ENOENT") && message.endsWith("mkdtemp 'no such dir/a-XXXXXX'"), "nowhere to make it");
}

function testDisposable() {
    let kept = "";
    {
        using temp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "tslang-"));
        kept = temp.path + "";
        // the options remove() has for itself: TypeScriptCompiler#2913
        fs.mkdirSync(path.join(kept, "c"));
        fs.rmSync(path.join(kept, "c"), { recursive: true, force: true });
        assert(!fs.existsSync(path.join(kept, "c")), "a directory in it removed");
        fs.mkdirSync(path.join(kept, "a"));
        fs.writeTextFileSync(path.join(kept, "a", "b.txt"), "b");
        assert(fs.existsSync(kept), "there in the block");
    }
    assert(kept.length > 0 && !fs.existsSync(kept), "and gone after it, with all it held");

    // a relative one, when the working directory is another by the end
    const start = process.cwd();
    const temp = fs.mkdtempDisposableSync("os_temp_test_");
    assert(!path.isAbsolute(temp.path) && fs.existsSync(temp.path), "a relative path stays one");
    process.chdir(os.tmpdir());
    temp.remove();
    temp.remove();
    process.chdir(start);
    assert(!fs.existsSync(temp.path), "the same one is removed");

    const gone = fs.mkdtempDisposableSync("os_temp_test_");
    fs.rmdirSync(gone.path);
    gone.remove();
    assert(errorOf(() => { fs.mkdtempDisposableSync("no such dir/a-"); }).startsWith("ENOENT"), "nowhere to make it");
}

function main() {
    testSystem();
    testTmpdir();
    testMkdtemp();
    testDisposable();
    console.log("ALL DONE");
}
