// flat of an array that holds arrays and other values (TypeScriptCompiler#1670)
function main() {
    assert([1, [2, 3]].flat().join() == "1,2,3" && ["a", ["b"], "c"].flat().join("") == "abc");
    assert([[1, 2], [3]].flat().join() == "1,2,3" && ["a", "b"].flat().length == 2);
    const mixed: (number | number[])[] = [1.5, [2], []];
    assert(mixed.flat().join() == "1.5,2" && mixed.length == 3);
    print("ALL DONE");
}

main();
