// A search that goes on from a place in the text looks at the character before it: `^`, `^` of `m`, `\b` and `\B`
// (TypeScriptCompiler#1643; libc++'s `^` also matched where the search went on: Emscripten, Android)
function found(text: string, expr: RegExp) {
    let result = "";
    for (const m of text.matchAll(expr)) result += `${m[0]};`;
    return result;
}

function same(text: string, expected: string) {
    if (text != expected) print(text, expected);
    assert(text == expected);
}

function main() {
    same(found("aaa", /^a/g), "a;");
    same(found("aaa", /^a/gm), "a;");
    same(found("aa\nab\nba", /^a./gm), "aa;ab;");
    same(found("a\na\na", /^a\n?/gm), "a\n;a\n;a;");
    same(found("a\na", /^a\n?/g), "a\n;");
    same(found("ab cd", /\b\w/g), "a;c;");
    same(found("ab cd", /\B\w/g), "b;d;");
    same(found("ab ab", /^ab|\b /g), "ab; ;");
    same(found("ab ab", /^ab|\b /gm), "ab; ;");
    same(found("aab", /^a|a(?=b)/g), "a;a;");

    const start = /^b/g;
    start.lastIndex = 1;
    assert(!start.test("ab"), "test goes on");
    const line = /^b/gm;
    line.lastIndex = 2;
    assert(line.test("a\nb") && line.lastIndex == 3, "test at a line's start");
    same("aaa".replace(/^a/g, () => "x"), "xaa");
    same("xaxb".split(/x/).join("|"), "|a|b");
    print("ALL DONE");
}

main();
