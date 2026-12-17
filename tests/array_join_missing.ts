// an element that is null or undefined is "" in join and in the array's text (TypeScriptCompiler#1674)
function main() {
    const s: (string | null)[] = [null, "a", null];
    const n: (number | undefined)[] = [1, undefined];
    assert(s.join("-") == "-a-" && n.join() == "1," && "" + n == "1,");
    assert([null, undefined, 1].join("-") == "--1" && [1, 2].join("+") == "1+2" && ["", "b"].join() == ",b");
    print("ALL DONE");
}

main();
