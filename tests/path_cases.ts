// path.posix and path.win32 against what Node gives: tests/path_cases.txt, which scripts/gen_path_cases.mjs writes.
function parsed(p: ParsedPath): string {
    return p.root + "|" + p.dir + "|" + p.base + "|" + p.name + "|" + p.ext;
}

function posix(name: string, a: string[]): string {
    const first = a.length > 0 ? a[0] + "" : "";
    if (name == "normalize") return path.posix.normalize(first);
    if (name == "isAbsolute") return path.posix.isAbsolute(first) ? "true" : "false";
    if (name == "dirname") return path.posix.dirname(first);
    if (name == "basename") return a.length > 1 ? path.posix.basename(first, a[1]) : path.posix.basename(first);
    if (name == "extname") return path.posix.extname(first);
    if (name == "parse") return parsed(path.posix.parse(first));
    if (name == "join") return path.posix.join(...a);
    if (name == "resolve") return path.posix.resolve(...a);
    if (name == "relative") return path.posix.relative(first, a[1]);
    if (name == "format") return path.posix.format({ root: a[0] + "", dir: a[1] + "", base: a[2] + "", name: a[3] + "", ext: a[4] + "" });
    return "no " + name;
}

function win32(name: string, a: string[]): string {
    const first = a.length > 0 ? a[0] + "" : "";
    if (name == "normalize") return path.win32.normalize(first);
    if (name == "isAbsolute") return path.win32.isAbsolute(first) ? "true" : "false";
    if (name == "dirname") return path.win32.dirname(first);
    if (name == "basename") return a.length > 1 ? path.win32.basename(first, a[1]) : path.win32.basename(first);
    if (name == "extname") return path.win32.extname(first);
    if (name == "parse") return parsed(path.win32.parse(first));
    if (name == "join") return path.win32.join(...a);
    if (name == "resolve") return path.win32.resolve(...a);
    if (name == "relative") return path.win32.relative(first, a[1]);
    if (name == "format") return path.win32.format({ root: a[0] + "", dir: a[1] + "", base: a[2] + "", name: a[3] + "", ext: a[4] + "" });
    return "no " + name;
}

function main() {
    let checked = 0;
    let wrong = 0;
    for (const raw of fs.readTextFileSync("tests/path_cases.txt").split("\n")) {
        const line = raw.endsWith("\r") ? raw.substring(0, raw.length - 1) : raw + "";
        if (line.length == 0) {
            continue;
        }

        const fields = line.split("\t");
        const args: string[] = [];
        for (let i = 3; i < fields.length; i++) {
            args.push(fields[i] + "");
        }

        const result = fields[0] == "posix" ? posix(fields[1], args) : win32(fields[1], args);
        checked++;
        if (result != fields[2]) {
            wrong++;
            if (wrong <= 40) {
                console.log(`${line} -- got ${result}`);
            }
        }
    }

    console.log(`${checked} cases, ${wrong} wrong`);
    assert(checked > 1000 && wrong == 0, "as Node");
    console.log("ALL DONE");
}
