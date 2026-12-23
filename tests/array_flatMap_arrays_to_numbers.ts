// flatMap of an array of arrays to numbers: -mm=own refused it for the arrays it is called on, which it does not put
// into the result (TypeScriptCompiler#2083: `@sharesElements("V")`, only the callback's elements V are shared)
function main() {
    const nested = [[1, 2], [3]];
    assert(nested.flatMap(x => x.map(v => v * 2)).join(",") == "2,4,6", "arrays to numbers");
    assert(["a b", "c"].flatMap(s => s.split(" ")).join(",") == "a,b,c", "strings to strings");
    // (the element itself: under -mm=own the callback gives a copy of it, TypeScriptCompiler#2089)
    assert(nested.flatMap(x => x).join(",") == "1,2,3", "the elements themselves");
    assert([["a", "b"], ["c"]].flatMap(x => x).join(",") == "a,b,c", "arrays of strings");
    assert(nested.length == 2 && nested[0].length == 2, "the arrays stay as they were");

    console.log("ALL DONE");
}
