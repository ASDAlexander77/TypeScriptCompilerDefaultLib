// fs.openSync: files that stay open. Works in __fs_open_test under the working directory, which it removes first and last.
const dir = "__fs_open_test";

function errorOf(f: () => void): string {
    try {
        f();
    } catch (e: Error) {
        return e.message;
    }

    return "";
}

function bytesOf(...values: number[]): Uint8Array {
    const bytes = new Uint8Array(values.length);
    for (let i = 0; i < values.length; i++) {
        bytes[i] = values[i];
    }

    return bytes;
}

function firstLine(path: string): string {
    using f = fs.openSync(path);
    return f.readLine() ?? "nothing";
}

function lines() {
    const path = dir + "/lines.txt";
    let long = "";
    for (let i = 0; i < 70000; i++) {
        long += "x";
    }

    // over the edge of the 64 KB read at a time, a "\r\n" on it, an empty line, and no line break at the end
    const edge = long.substring(0, 65535 - 6);
    fs.writeTextFileSync(path, "first\n" + edge + "\r\n\n" + long + "\naé€😀\r\na\rb\nlast");
    using f = fs.openSync(path);
    assert(f.readLine() == "first", "a line");
    assert(f.position == 6, "after it");
    assert(f.readLine() == edge, "a \\r\\n over the edge");
    const third = f.readLine();
    assert(third != undefined && third == "", "an empty line");
    assert(f.readLine() == long, "a line longer than a read");
    const at = f.position;
    assert(f.readLine() == "aé€😀", "UTF-8");
    assert(f.readLine() == "a\rb", "a \\r inside");
    assert(f.readLine() == "last", "no line break");
    assert(f.readLine() == undefined, "the end");
    assert(f.readLine() == undefined, "and again");
    assert(f.position == f.size(), "all of it");

    // a line, then bytes, then a line: each goes on where the other ended
    f.position = at;
    assert(f.readLine() == "aé€😀", "back");
    const two = new Uint8Array(2);
    assert(f.read(two) == 2 && two[0] == 97 && two[1] == 13, "bytes after a line");
    assert(f.readLine() == "b", "a line after bytes");
    assert(firstLine(path) == "first", "given back out of using");

    fs.writeTextFileSync(path, "");
    assert(firstLine(path) == "nothing", "an empty file");
    fs.writeTextFileSync(path, "\n");
    assert(firstLine(path) == "", "one line break");

    // what is added while it is open is there
    using growing = fs.openSync(path);
    growing.readLine();
    assert(growing.readLine() == undefined, "nothing more yet");
    fs.appendTextFileSync(path, "more\n");
    assert(growing.readLine() == "more", "and now");
}

function flags() {
    const path = dir + "/flags.txt";
    const none = dir + "/none.txt";
    for (const flag of ["r", "r+"]) {
        assert(errorOf(() => { fs.openSync(none, flag); }).startsWith("ENOENT"), flag + " needs a file");
    }

    for (const flag of ["w", "w+", "a", "a+", "wx", "wx+", "w+x", "ax", "ax+"]) {
        fs.rmSync(none, { force: true });
        fs.openSync(none, flag).close();
        assert(fs.statSync(none).size == 0, flag + " makes one");
        fs.writeTextFileSync(none, "old");
        const error = errorOf(() => { fs.openSync(none, flag).close(); });
        if (flag.includes("x")) {
            assert(error.startsWith("EEXIST"), flag + " wants none");
            assert(fs.readTextFileSync(none) == "old", flag + " leaves it alone");
        } else {
            assert(error == "", flag + " opens one");
            assert(fs.readTextFileSync(none) == (flag.startsWith("w") ? "" : "old"), flag + " and its content");
        }
    }

    for (const flag of ["", "x", "rx", "r++", "wxx", "+r", "R", "rw", "w "]) {
        assert(errorOf(() => { fs.openSync(none, flag); }).startsWith("EINVAL"), "no such flags: " + flag);
    }

    assert(errorOf(() => { fs.openSync(dir, "r"); }).startsWith("EISDIR"), "a directory to read");
    assert(errorOf(() => { fs.openSync(dir, "w"); }).startsWith("EISDIR"), "a directory to write");
    const missing = errorOf(() => { fs.openSync(dir + "/no/such"); });
    assert(missing.startsWith("ENOENT: ") && missing.endsWith(", open '" + dir + "/no/such'"), missing);

    // each is for what it says
    fs.writeTextFileSync(path, "0123456789");
    const one = new Uint8Array(1);
    {
        using f = fs.openSync(path);
        assert(errorOf(() => { f.write(one); }).startsWith("EBADF"), "r does not write");
        assert(errorOf(() => { f.writeText("a"); }).startsWith("EBADF"), "nor text");
        assert(errorOf(() => { f.truncate(); }).startsWith("EBADF"), "nor cut");
        f.sync();
    }
    {
        using f = fs.openSync(path, "a");
        assert(errorOf(() => { f.read(one); }).startsWith("EBADF"), "a does not read");
        assert(errorOf(() => { f.readLine(); }).startsWith("EBADF"), "nor lines");
        assert(errorOf(() => { f.write(one, 0); }).startsWith("EINVAL"), "a has no positions to write at");
    }
    {
        using f = fs.openSync(path, "r+");
        f.writeText("ab");
        assert(f.position == 2, "after what it wrote");
        assert(f.readLine() == "23456789", "and reads on from there");
    }
    {
        // to the end, and the position is for reading
        using f = fs.openSync(path, "a+");
        assert(f.read(one) == 1 && one[0] == 97, "from the start");
        f.writeText("c");
        fs.appendTextFileSync(path, "d");
        f.writeText("e\n");
        assert(f.position == 1, "where it was");
        assert(f.readLine() == "b23456789cde", "all at the end");
        f.truncate(3);
        f.writeText("f");
    }

    assert(fs.readTextFileSync(path) == "ab2f", "cut, and then the end is there");
    {
        using f = fs.openSync(path, "w+");
        f.writeText("line\n");
        f.position = 0;
        assert(f.readLine() == "line", "reads what it wrote");
    }
}

function positions() {
    const path = dir + "/bytes.bin";
    using f = fs.openSync(path, "w+");
    f.write(bytesOf(0, 1, 2, 3, 4, 5, 6, 7));
    const two = new Uint8Array(2);
    assert(f.read(two) == 0, "at the end");
    assert(f.read(two, 7) == 1 && two[0] == 7, "one byte is left there");
    assert(f.read(two, 100) == 0, "past the end");
    f.write(bytesOf(9), 1);
    assert(f.position == 8, "not moved");
    assert(f.read(two, 0) == 2 && two[0] == 0 && two[1] == 9, "0 is a position");
    assert(f.read(new Uint8Array(0)) == 0, "no bytes");
    f.write(new Uint8Array(0));

    f.position = 10;
    f.write(bytesOf(1));
    assert(f.size() == 11, "past the end");
    assert(f.read(two, 8) == 2 && two[0] == 0 && two[1] == 0, "zeros between");
    f.truncate(20);
    assert(f.size() == 20 && f.position == 11, "longer, and the position stays");
    f.truncate();
    assert(f.size() == 0 && f.position == 11, "empty");
    f.sync();

    for (const bad of [-1, 0.5, NaN, Infinity, 1e300]) {
        assert(errorOf(() => { f.position = bad; }).startsWith("EINVAL"), `position ${bad}`);
        assert(errorOf(() => { f.read(two, bad); }).startsWith("EINVAL"), `read at ${bad}`);
        assert(errorOf(() => { f.write(two, bad); }).startsWith("EINVAL"), `write at ${bad}`);
        assert(errorOf(() => { f.truncate(bad); }).startsWith("EINVAL"), `truncate to ${bad}`);
    }

    assert(f.position == 11 && f.size() == 0, "nothing happened");

    // a position that is more than an int is no small one
    assert(f.read(two, 5000000000) == 0, "far past the end");
    f.position = 5000000000;
    assert(f.position == 5000000000, "past 2 GB");
}

function closing() {
    const path = dir + "/closed.txt";
    const f = fs.openSync(path, "w+");
    f.writeText("text");
    f.close();
    f.close();
    const one = new Uint8Array(1);
    assert(errorOf(() => { f.read(one); }) == "EBADF: bad file descriptor, read '" + path + "'", "read");
    assert(errorOf(() => { f.readLine(); }).startsWith("EBADF"), "readLine");
    assert(errorOf(() => { f.write(one); }).startsWith("EBADF"), "write");
    assert(errorOf(() => { f.writeText("a"); }).startsWith("EBADF"), "writeText");
    assert(errorOf(() => { f.size(); }).startsWith("EBADF"), "size");
    assert(errorOf(() => { f.truncate(); }).startsWith("EBADF"), "truncate");
    assert(errorOf(() => { f.sync(); }).startsWith("EBADF"), "sync");
    assert(errorOf(() => { f.position = 0; }).startsWith("EBADF"), "position");
    assert(errorOf(() => { bytesOf(f.position); }).startsWith("EBADF"), "position");

    // open, it can be renamed and removed, and an error closes it too
    const moved = dir + "/moved.txt";
    const error = errorOf(() => {
        using open = fs.openSync(path);
        fs.renameSync(path, moved);
        assert(open.readLine() == "text", "renamed");
        throw new Error("out");
    });
    assert(error == "out", "the error");
    fs.rmSync(moved);
    assert(!fs.existsSync(moved), "gone");

    // more than a process may have open at a time, were they not closed
    for (let i = 0; i < 3000; i++) {
        using many = fs.openSync(path, "w");
        many.writeText("a");
    }
}

let seed: number = 12345;
function random(below: number): number {
    seed = (seed * 48271) % 2147483647;
    return Math.floor(seed / 64) % below;
}

// random calls, on a file and on an array
function compared() {
    using f = fs.openSync(dir + "/random.bin", "w+");
    const model: number[] = [];
    let position = 0;
    for (let round = 0; round < 4000; round++) {
        const what = random(8);
        const count = random(40);
        const given = random(2) == 1;
        const at = given ? random(300) : position;
        if (what < 2) {
            const bytes = new Uint8Array(count);
            while (count > 0 && model.length < at) {
                model.push(0);
            }

            for (let i = 0; i < count; i++) {
                // many line breaks
                const value = random(4) == 0 ? 10 : random(5) == 0 ? 13 : 97 + random(20);
                bytes[i] = value;
                if (at + i < model.length) {
                    model[at + i] = value;
                } else {
                    model.push(value);
                }
            }

            if (given) {
                f.write(bytes, at);
            } else {
                f.write(bytes);
                position += count;
            }
        } else if (what < 4) {
            const bytes = new Uint8Array(count);
            const got = given ? f.read(bytes, at) : f.read(bytes);
            const expected = Math.max(0, Math.min(count, model.length - at));
            assert(got == expected, `round ${round}: read ${got}, not ${expected}`);
            for (let i = 0; i < got; i++) {
                assert(bytes[i] == model[at + i], `round ${round}: byte ${i}`);
            }

            if (!given) {
                position += got;
            }
        } else if (what < 7) {
            const line = f.readLine();
            if (position >= model.length) {
                assert(line == undefined, `round ${round}: a line past the end`);
            } else {
                let end = position;
                while (end < model.length && model[end] != 10) {
                    end++;
                }

                const next = end < model.length ? end + 1 : end;
                if (end < model.length && end > position && model[end - 1] == 13) {
                    end--;
                }

                // up to its first 0, as a string is
                let text = "";
                for (let i = position; i < end && model[i] != 0; i++) {
                    text += String.fromCharCode(model[i]);
                }

                assert(line == text, `round ${round}: a line`);
                position = next;
            }
        } else if (given) {
            position = random(300);
            f.position = position;
        } else if (random(5) == 0) {
            const length = random(300);
            f.truncate(length);
            while (model.length > length) {
                model.pop();
            }

            while (model.length < length) {
                model.push(0);
            }
        }

        assert(f.position == position, `round ${round}: position ${f.position}, not ${position}`);
        assert(f.size() == model.length, `round ${round}: size ${f.size()}, not ${model.length}`);
    }
}

function main() {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir);
    lines();
    flags();
    positions();
    closing();
    compared();
    fs.rmSync(dir, { recursive: true });
    console.log("ALL DONE");
}
