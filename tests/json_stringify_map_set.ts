// JSON.stringify writes a Map or a Set as {}, as JavaScript does; it wrote the library's own fields
// (TypeScriptCompiler#1957).
function main() {
    assert(JSON.stringify(new Set([1])) == "{}");
    assert(JSON.stringify({ tags: new Map([["a", 1]]) }) == '{"tags":{}}');
    assert(JSON.stringify([new Set([1]), new Set([2])]) == "[{},{}]");
    print("ALL DONE");
}
