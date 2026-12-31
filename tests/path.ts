// path: the rules of the system it runs on, and the working directory. The rest is in path_cases.ts.
function main() {
    const windows = process.platform() == "win32";
    const cwd = process.cwd();
    assert(path.sep() == (windows ? "\\" : "/"), "sep");
    assert(path.delimiter() == (windows ? ";" : ":"), "delimiter");
    assert(path.posix.sep() == "/" && path.win32.sep() == "\\", "sep of each");
    assert(path.posix.delimiter() == ":" && path.win32.delimiter() == ";", "delimiter of each");

    const name = "app";
    assert(path.join("build", "..", "dist", name + ".js") == "dist" + path.sep() + "app.js", "join");
    assert(path.join() == ".", "join of nothing");
    assert(path.normalize("a/./b/") == "a" + path.sep() + "b" + path.sep(), "normalize");
    assert(path.basename("/a/b.test.ts", ".ts") == "b.test" && path.basename("/a/b") == "b", "basename");
    assert(path.dirname("/a/b") == "/a" && path.extname("a.tar.gz") == ".gz", "dirname, extname");
    assert(path.isAbsolute("/a") && !path.isAbsolute("a"), "isAbsolute");
    assert(path.isAbsolute("C:\\a") == windows, "a drive");

    // the working directory
    assert(path.resolve() == cwd && path.resolve("") == cwd && path.resolve(".") == cwd, "resolve of nothing");
    assert(path.resolve("tests", "path.ts") == cwd + path.sep() + "tests" + path.sep() + "path.ts", "resolve");
    assert(fs.existsSync(path.resolve("tests/path.ts")), "and it is there");
    assert(path.resolve("tests", "..") == cwd, "and back");
    assert(path.isAbsolute(path.posix.resolve("a")) && path.posix.resolve("a").endsWith("/a"), "the other rules");
    assert(path.win32.resolve("a").endsWith("\\a") && !path.win32.resolve("a").includes("/"), "the other rules");
    assert(path.relative("tests", "src") == ".." + path.sep() + "src", "relative");
    assert(path.relative(cwd, "tests") == "tests" && path.relative("tests", "tests/") == "", "relative to it");
    if (windows) {
        const drive = cwd.substring(0, 2);
        assert(path.resolve(drive + "x") == cwd + "\\x", "a path from the drive's own directory");
        assert(path.resolve("\\x") == drive + "\\x", "a path from the drive's root");
    }

    // parse, and back
    const p = path.parse(path.join(cwd, "notes.txt"));
    assert(p.dir == cwd && p.base == "notes.txt" && p.name == "notes" && p.ext == ".txt", "parse");
    assert(path.format(p) == path.join(cwd, "notes.txt"), "format");
    assert(path.format({ dir: "a", name: "b", ext: "c" }) == "a" + path.sep() + "b.c", "format of some");

    // a program's own path
    const own = (path: string) => path.length;
    assert(own("four") == 4, "a parameter named path");
    console.log("ALL DONE");
}
