// Writes the cases tests/path_cases.ts checks: what Node's path gives.
//   node scripts/gen_path_cases.mjs > tests/path_cases.stdin
//   node scripts/gen_path_cases.mjs 50000 [seed]     as many random cases, for a wide comparison by hand
// A line is a case: the rules, the function, the result and the arguments, with tabs between. The result of parse is its
// root, dir, base, name and ext with "|" between; format takes the same five.
import path from "node:path";

const paths = [
    "", ".", "..", "...", "/", "//", "///", "a", "a/", "a//", "/a", "/a/", "//a", "//a/", "a/b", "a/b/", "a//b", "a/./b", "a/../b", "a/b/..",
    "a/b/../", "a/../..", "a/../../b", "../a", "../../a", "./a", "./", "../", "/..", "/../a", "/a/../..", "/a/b/c.txt", "/a/b/c.txt/",
    "/a/b/../c.txt", "a.b", ".a", ".a.b", "..a", "a.", "a..", "a.b/", "a.b/c", ".bashrc", "/x/.bashrc", "archive.tar.gz", "/home/me/notes.txt",
    "é/ü.txt", "a b/c d.e f", "/a.b/c", "a/.b", "a/..b", "a/b.",
    "\\", "\\\\", "a\\", "\\a", "a\\b", "a\\..\\b", "a\\b/c", "\\a\\b", "C:", "c:", "C:.", "C:..", "C:\\", "C:/", "C:a", "C:a\\b.c", "C:\\a", "C:\\a\\",
    "C:\\a\\b.txt", "C:/a/../b", "C:\\..\\a", "C:..\\a", "C:a\\..\\..\\b", "C:\\\\a\\\\b", "1:\\a", "ab:\\c", "a:b:c", "./C:a", "./a/../C:/x", "a/../b:/c",
    "\\\\h", "\\\\h\\", "\\\\h\\s", "\\\\h\\s\\", "\\\\h\\s\\a", "\\\\h\\s\\a\\..\\..\\b", "//h/s/a.b", "//h//s//a", "\\\\\\h\\s", "\\\\?\\C:\\a", "\\\\.\\pipe\\x",
    "\\\\?\\C:\\a\\..\\b", "con", "con\\", "NUL.", ":", "con:", "con:a", "CON:../a", "x/con:../a", "nul:", "com1:x", "\\\\?\\nul:\\a", "\\\\.\\con:..\\a", "file:x", "a:", "\\C:\\a",
];
const suffixes = ["", ".txt", "txt", "c.txt", "b", ".b", "/b", "xa", "x", ".b.c"];
const joins = [
    [], [""], ["", ""], ["", "a"], ["a", ""], ["a", "b"], ["a", "/b"], ["a/", "/b"], ["a", "..", "b"], ["a", "..", ".."], ["..", "a"], ["/", "a"], ["/", "..", "a"],
    ["a", "b", "../../.."], [".", "a"], ["a", "."], ["", "/a"], ["/", "/a"], ["//", "a"], ["//a", "b"], ["//a/", "b"], ["", "//a", "b"], ["/", "/a", "b"],
    ["\\\\h", "s", "a"], ["\\", "\\h", "s"], ["C:", "a"], ["C:\\", "a"], ["C:\\a", "..\\..", "b"], ["C:a", "b"], ["a", "C:\\b"], [".", "C:\\b"], ["a", "..", "C:b"],
    ["con:", "a"], ["a", "con:..\\b"], ["build", "..", "dist", "app.js"],
];
// absolute, so that the working directory does not matter
const resolves = {
    posix: [["/"], ["/a"], ["/a", "b"], ["/a", "../b"], ["/a", "/b"], ["/a", "", "b/"], ["/a/b", "../../../c"], ["/a//b/./c/"], ["/", "a", ".."], ["x", "/y", "z"], ["/a\\b", "c"]],
    win32: [["C:\\"], ["C:\\a"], ["C:/a", "b"], ["C:\\a", "..\\b"], ["C:\\a", "D:\\b"], ["C:\\a", "\\b"], ["C:\\a", "/b", "c"], ["D:\\x", "C:\\a", "D:y"], ["C:\\a", "c:b"],
        ["\\\\h\\s", "a"], ["\\\\h\\s\\a", "..\\..\\b"], ["\\\\h\\s\\", "\\a"], ["C:\\a", "\\\\h\\s\\b"], ["\\\\?\\C:\\a", "b"], ["//h/s", "//h/s/b", "c"], ["C:\\a\\\\b\\.\\"]],
};
const relatives = {
    posix: ["/", "/a", "/a/", "/a/b", "/a/bc", "/a/b/c", "/d", "/A/b", "/a/../d"],
    win32: ["C:\\", "C:\\a", "c:/A/", "C:\\a\\b", "C:\\a\\bc", "C:\\A\\B\\c", "D:\\", "D:\\a", "\\\\h\\s", "\\\\h\\s\\a", "\\\\H\\S\\a\\b", "\\\\h\\t\\a", "\\\\i\\s\\a", "C:\\É\\x", "C:\\é\\y"],
};
const formats = [
    ["", "", "", "", ""], ["/", "", "a.b", "", ""], ["/", "/", "a", "", ""], ["/", "/x", "a", "", ""], ["", "x", "", "n", ".e"], ["", "x", "", "n", "e"], ["", "", "", "n", ""],
    ["", "", "b", "n", ".e"], ["C:\\", "C:\\", "a", "", ""], ["C:\\", "C:\\x", "", "n", "e"], ["", "x", "", "", ""], ["/", "", "", "", ".e"],
];

const lines = [];
function put(rules, name, result, args) {
    lines.push([rules, name, String(result), ...args].join("\t"));
}

function parsed(p) {
    return [p.root, p.dir, p.base, p.name, p.ext].join("|");
}

function one(rules, p) {
    const api = path[rules];
    for (const name of ["normalize", "isAbsolute", "dirname", "basename", "extname"]) {
        put(rules, name, api[name](p), [p]);
    }

    put(rules, "parse", parsed(api.parse(p)), [p]);
}

const count = Number(process.argv[2] ?? 0);
if (count > 0) {
    let seed = Number(process.argv[3] ?? 1);
    const random = (n) => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return Math.floor(seed / 65536) % n;
    };
    const pieces = ["/", "/", "\\", "\\", ".", "..", "a", "b", "A", "bc", ".x", "C:", "c:", "D:", ":", "con:", "NUL", "com1:", "?", "é", " ", "//h/s", "\\\\?\\", "\\\\.\\"];
    const make = (most) => Array.from({ length: random(most) }, () => pieces[random(pieces.length)]).join("");
    const root = { posix: ["/", "/a/", "//"], win32: ["C:\\", "c:/a/", "D:\\", "\\\\h\\s\\", "//h/s/a/", "\\\\?\\C:\\"] };
    while (lines.length < count) {
        for (const rules of ["posix", "win32"]) {
            const absolute = () => root[rules][random(root[rules].length)] + make(6);
            const api = path[rules];
            one(rules, make(9));
            const p = make(6), s = make(4);
            put(rules, "basename", api.basename(p, s), [p, s]);
            const parts = [make(5), make(4), make(4)];
            put(rules, "join", api.join(...parts), parts);
            // no drive but C: and D:, which are not the working directory's in a run without them
            const from = [absolute(), make(4), make(4)];
            put(rules, "resolve", api.resolve(...from), from);
            const pair = [absolute(), absolute()];
            put(rules, "relative", api.relative(...pair), pair);
        }
    }
} else {
    for (const rules of ["posix", "win32"]) {
        const api = path[rules];
        for (const p of paths) {
            one(rules, p);
        }

        for (const p of ["/a/b/c.txt", "c.txt", "a/b", "a/", "b", "//", "C:b", "a\\b.txt", "x.b.c"]) {
            for (const s of suffixes) {
                put(rules, "basename", api.basename(p, s), [p, s]);
            }
        }

        for (const parts of joins) {
            put(rules, "join", api.join(...parts), parts);
        }

        for (const parts of resolves[rules]) {
            put(rules, "resolve", api.resolve(...parts), parts);
        }

        for (const from of relatives[rules]) {
            for (const to of relatives[rules]) {
                put(rules, "relative", api.relative(from, to), [from, to]);
            }
        }

        for (const [root, dir, base, name, ext] of formats) {
            put(rules, "format", api.format({ root, dir, base, name, ext }), [root, dir, base, name, ext]);
        }
    }
}

process.stdout.write(lines.join("\n") + "\n");
