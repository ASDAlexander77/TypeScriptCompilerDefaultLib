// localeCompare's options: sensitivity "base" (and "accent") take letters that differ only in case as equal
// (TypeScriptCompiler#1790)
function main() {
    assert("a".localeCompare("A", undefined, { sensitivity: "base" }) == 0, "base: case is no difference");
    assert("a".localeCompare("b", undefined, { sensitivity: "base" }) < 0, "base: letters still are");
    assert("B".localeCompare("a", undefined, { sensitivity: "accent" }) > 0, "accent: b after a");
    const words = ["b", "A", "a"];
    words.sort((x, y) => x.localeCompare(y, undefined, { sensitivity: "base" }));
    assert(words[2] == "b", "sorted by letter");
    print("ALL DONE");
}
