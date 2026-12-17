// an element that is null or undefined is "" in join and in the array's text (TypeScriptCompiler#1674), and arrays of
// different arrays have the text of each (#1676)
function main() {
    const s: (string | null)[] = [null, "a", null];
    const n: (number | undefined)[] = [1, undefined];
    assert(s.join("-") == "-a-" && n.join() == "1," && "" + n == "1,");
    assert([null, undefined, 1].join("-") == "--1" && [1, 2].join("+") == "1+2" && ["", "b"].join() == ",b");
    const mixed = [[1], ["a"]];
    const missing = [[1, null], [2]];
    assert(mixed.join(";") == "1;a" && missing.join(";") == "1,;2" && String(missing) == "1,,2");
    print("ALL DONE");
}

main();
