// localeCompare's `numeric: true` (TypeScriptCompiler#1977): runs of digits compare by value, "9" before "10"; letters
// decide over the whole text before case does.
function main() {
    const numeric = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });
    assert(["10", "9", "1", "2b"].sort(numeric).join() == "1,2b,9,10", "numbers by value");
    assert(["file10.txt", "file2.txt", "File1.txt", "file02.txt", "file1a.txt"].sort(numeric).join() == "File1.txt,file1a.txt,file2.txt,file02.txt,file10.txt", "file names");
    assert(numeric("item20", "item3") == 1 && numeric("x", "x1") == -1 && numeric("a7", "a7") == 0, "single comparisons");
    assert("a1".localeCompare("A1", undefined, { numeric: true, sensitivity: "base" }) == 0, "with sensitivity");
    assert(["v1.10", "v1.9", "v1.10.1"].sort((a, b) => a.localeCompare(b, "en", { numeric: true })).join() == "v1.9,v1.10,v1.10.1", "versions");
    assert(["10", "9"].sort((a, b) => a.localeCompare(b)).join() == "10,9", "without it, as text");
    print("ALL DONE");
}
