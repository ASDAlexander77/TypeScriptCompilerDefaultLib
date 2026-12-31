function errorOf(f: () => void) {
    try {
        f();
    } catch (e: Error) {
        return e.message;
    }

    return "";
}

// what has changed until there is nothing more: a busy computer may take longer than one call to do it all
function all(watcher: fs.Watcher) {
    let found = "";
    let paths = watcher.changes(10000);
    while (paths.length > 0) {
        for (const p of paths) {
            if (!`,${found},`.includes(`,${p},`)) {
                found += (found.length > 0 ? "," : "") + p;
            }
        }

        paths = watcher.changes(300);
    }

    return found;
}

function testFlat(dir: string) {
    fs.writeTextFileSync(dir + "/old.txt", "old");
    fs.mkdirSync(dir + "/sub");
    using watcher = fs.watch(dir);
    assert(watcher.path == dir, "its path");
    let start = performance.now();
    assert(watcher.changes(200).length == 0, "nothing has changed");
    assert(performance.now() - start >= 190, "for that long");
    assert(watcher.changes(0).length == 0, "nor now");

    fs.writeTextFileSync(dir + "/new é.txt", "a");
    assert(all(watcher) == "new é.txt", "a new file");
    fs.appendTextFileSync(dir + "/old.txt", "b");
    assert(all(watcher) == "old.txt", "one written to");
    fs.renameSync(dir + "/old.txt", dir + "/other.txt");
    const renamed = all(watcher);
    assert(renamed == "old.txt,other.txt" || renamed == "other.txt,old.txt", "one renamed, by both names");
    fs.rmSync(dir + "/other.txt");
    assert(all(watcher) == "other.txt", "one removed");

    // as an editor saves
    fs.writeTextFileSync(dir + "/.new é.txt.tmp", "c");
    fs.renameSync(dir + "/.new é.txt.tmp", dir + "/new é.txt");
    assert(`,${all(watcher)},`.includes(",new é.txt,"), "one replaced");

    fs.readTextFileSync(dir + "/new é.txt");
    fs.readdirSync(dir);
    assert(watcher.changes(300).length == 0, "reading is no change");
    fs.writeTextFileSync(dir + "/sub/below.txt", "d");
    assert(watcher.changes(300).length == 0, "what is below is not told of");
}

function testRecursive(dir: string) {
    fs.mkdirSync(dir + "/a/b", { recursive: true });
    fs.mkdirSync(dir + "/node_modules/x", { recursive: true });
    const ignore = ["node_modules", ".git"];
    const options: WatchOptions = { recursive: true, ignore: ignore };
    using watcher = fs.watch(dir, options);
    fs.writeTextFileSync(dir + "/a/b/c.txt", "c");
    assert(all(watcher) == "a/b/c.txt", "a file far below, and not its directories");

    fs.writeTextFileSync(dir + "/node_modules/x/y.txt", "y");
    fs.mkdirSync(dir + "/a/.git");
    fs.writeTextFileSync(dir + "/a/.git/index", "i");
    assert(watcher.changes(300).length == 0, "what is ignored, at any depth");

    // a directory that comes with files at once, before anything can watch it
    fs.mkdirSync(dir + "/n/m", { recursive: true });
    fs.writeTextFileSync(dir + "/n/m/first.txt", "1");
    const first = `,${all(watcher)},`;
    assert(first.includes(",n,") && first.includes(",n/m,") && first.includes(",n/m/first.txt,"), "a new directory and what is in it");
    fs.writeTextFileSync(dir + "/n/m/second.txt", "2");
    assert(all(watcher) == "n/m/second.txt", "it is watched from then on");

    fs.renameSync(dir + "/n", dir + "/moved");
    const moved = `,${all(watcher)},`;
    assert(moved.includes(",n,") && moved.includes(",moved,"), "a directory renamed");
    fs.writeTextFileSync(dir + "/moved/m/second.txt", "3");
    assert(all(watcher) == "moved/m/second.txt", "by its new name");

    fs.rmSync(dir + "/moved", { recursive: true });
    const removed = `,${all(watcher)},`;
    assert(removed.includes(",moved,") && removed.includes(",moved/m/second.txt,"), "a directory removed");
}

function scribble(file: string, milliseconds: number) {
    const start = performance.now();
    let count = 0;
    while (performance.now() - start < milliseconds) {
        fs.appendTextFileSync(file, "line\n");
        count++;
        sleep(5);
    }

    return count;
}

function testTogether(dir: string) {
    using watcher = fs.watch(dir);
    // before the first call
    for (let i = 0; i < 20; i++) {
        fs.writeTextFileSync(`${dir}/${i + 10}.txt`, "x");
        fs.appendTextFileSync(`${dir}/${i + 10}.txt`, "y");
    }

    const paths = watcher.changes();
    assert(paths.length == 20 && paths[0] == "10.txt" && paths[19] == "29.txt", "all in one answer, once and sorted");
    assert(watcher.changes(200).length == 0, "and not again");

    // one that goes on does not hold the answer until it stops
    const start = performance.now();
    const writer = Thread.spawn(() => scribble(dir + "/log.txt", 5000));
    const busy = watcher.changes();
    const took = performance.now() - start;
    assert(busy.length == 1 && busy[0] == "log.txt" && took < 4500, "a file written to all the time");
    assert(writer.join() > 0, "it wrote");
}

// more than the system keeps between two calls
function testTooMuch(dir: string) {
    using watcher = fs.watch(dir);
    // Linux keeps 16384 of them, and a rename is two; Windows keeps 64 KB
    fs.writeTextFileSync(dir + "/a", "");
    for (let i = 0; i < 5000; i++) {
        fs.renameSync(dir + "/a", dir + "/b");
        fs.renameSync(dir + "/b", dir + "/a");
    }

    const paths = watcher.changes(10000);
    assert(paths.length == 1 && paths[0] == ".", "anything may have changed");
    let left = watcher.changes(200);
    while (left.length > 0) {
        left = watcher.changes(200);
    }

    fs.writeTextFileSync(dir + "/after.txt", "x");
    assert(all(watcher) == "after.txt", "and it goes on");
}

function testEnd(dir: string) {
    fs.writeTextFileSync(dir + "/file.txt", "x");
    const missing = errorOf(() => { fs.watch(dir + "/nothing"); });
    assert(missing.startsWith("ENOENT") && missing.endsWith(`watch '${dir}/nothing'`), "a directory that is not there");
    assert(errorOf(() => { fs.watch(dir + "/file.txt"); }).startsWith("ENOTDIR"), "a file");

    const watcher = fs.watch(dir);
    watcher.close();
    watcher.close();
    assert(errorOf(() => { watcher.changes(0); }).startsWith("EBADF"), "closed");

    fs.mkdirSync(dir + "/gone");
    using other = fs.watch(dir + "/gone");
    fs.rmdirSync(dir + "/gone");
    assert(errorOf(() => { other.changes(10000); }).startsWith("ENOENT"), "the directory itself is removed");
    assert(errorOf(() => { other.changes(10000); }).startsWith("ENOENT"), "and stays so");
}

function main() {
    const dir = `fs_watch_test_${process.pid()}`;
    fs.rmSync(dir, { recursive: true, force: true });
    const names = ["flat", "recursive", "together", "much", "end"];
    for (const name of names) {
        fs.mkdirSync(`${dir}/${name}`, { recursive: true });
    }

    testFlat(dir + "/flat");
    testRecursive(dir + "/recursive");
    testTogether(dir + "/together");
    testTooMuch(dir + "/much");
    testEnd(dir + "/end");
    fs.rmSync(dir, { recursive: true, force: true });
    console.log("ALL DONE");
}
