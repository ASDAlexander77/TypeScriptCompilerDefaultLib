// JSON.stringify of null or undefined beside objects, class objects, tuples and arrays (TypeScriptCompiler#1734)
class C {
    n = 1;
}

function same(text: string, expected: string) {
    if (text != expected) print(text, expected);
    assert(text == expected);
}

same(JSON.stringify([{ a: 1 }, null]), '[{"a":1},null]');
same(JSON.stringify([null, { a: 1, b: [null, { c: "d" }] }]), '[null,{"a":1,"b":[null,{"c":"d"}]}]');
same(JSON.stringify([{ a: 1 }, undefined]), '[{"a":1},null]');
same(JSON.stringify([{ a: 1 }, { b: "x" }, null]), '[{"a":1},{"b":"x"},null]');
same(JSON.stringify([1, { a: 1 }, { b: "x" }, null, "s"]), '[1,{"a":1},{"b":"x"},null,"s"]');
same(JSON.stringify([new C(), null]), '[{"n":1},null]');
same(JSON.stringify([[1, 2], null]), '[[1,2],null]');
const none: { x: string } | null = null;
same(JSON.stringify(none), "null");
const pair: [number, string] | null = [1, "a"];
same(JSON.stringify(pair), '[1,"a"]');
print("ALL DONE");
