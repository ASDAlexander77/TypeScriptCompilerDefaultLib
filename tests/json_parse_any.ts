// not own: -mm=own reads no `any` by key (JsonValue.parse is the one to use there)
// JSON.parse gives what JavaScript's does, in an `any`: members read by name (TypeScriptCompiler#1782)
function main() {
    const o = JSON.parse('{"a":1,"b":[true,null,"s"],"c":{"d":2.5}}');
    assert(o.a == 1, "a number member");
    assert(o.c.d == 2.5, "a member of a member");
    assert(o.b.length == 3 && o.b[0] == true && o.b[1] === null && o.b[2] == "s", "an array member");
    assert(JSON.stringify(o) == '{"a":1,"b":[true,null,"s"],"c":{"d":2.5}}', "written back");
    assert(JSON.parse("[1, 2]").length == 2 && JSON.parse("null") === null && JSON.parse('"x"') == "x", "the other kinds");
    print("ALL DONE");
}
