// not own: a replacer function reads the values as `any` by key, which -mm=own does not do
// JSON.stringify's replacer function (TypeScriptCompiler#1976): called with each key and value from the top down; what it
// gives is written, and undefined leaves a member out (null in an array).
interface Item {
    name: string;
    price: number;
    secret?: string;
}

function main() {
    const items: Item[] = [{ name: "a", price: 1.5, secret: "x" }, { name: "b", price: 2 }];
    assert(JSON.stringify(items, (k, v) => k === "secret" ? undefined : v) == '[{"name":"a","price":1.5},{"name":"b","price":2}]', "a member left out");
    assert(JSON.stringify([1, 2, 3], (k, v) => v === 2 ? undefined : v) == "[1,null,3]", "null in an array");
    assert(JSON.stringify({ n: 1, nested: { m: 2, s: "t" } }, (k, v) => typeof v === "number" ? v * 10 : v) == '{"n":10,"nested":{"m":20,"s":"t"}}', "values replaced");
    assert(JSON.stringify({ a: 1 }, (k, v) => k === "" ? { wrapped: v } : v) == '{"wrapped":{"a":1}}', "the top value, key \"\"");
    assert(JSON.stringify({ a: 1, b: 2 }, ["b"]) == '{"b":2}', "a replacer array still");
    print("ALL DONE");
}
