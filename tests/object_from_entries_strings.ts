// Object.fromEntries of pairs of strings, and of numbers (TypeScriptCompiler#1967: under -mm=own the string values were a
// borrow of the pairs, refused inside the library).
function main() {
    const o = Object.fromEntries([["x", "p"], ["y", "q"]]);
    assert(JSON.stringify(o) == '{"x":"p","y":"q"}', "strings");
    const n = Object.fromEntries([["x", 1], ["y", 2]]);
    assert(JSON.stringify(n) == '{"x":1,"y":2}', "numbers");
    const mixed = Object.fromEntries([["x", 1], ["y", "z"]]);
    assert(JSON.stringify(mixed) == '{"x":1,"y":"z"}', "numbers and strings");
    const later = Object.fromEntries([["k", "a"], ["k", "b"]]);
    assert(JSON.stringify(later) == '{"k":"b"}', "a later value of a key");
    print("ALL DONE");
}
