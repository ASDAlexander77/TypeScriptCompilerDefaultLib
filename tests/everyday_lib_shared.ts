// not own: a Set of functions, an `any` walked by key, a Set given as an Iterable
function total(items: Iterable<number>) {
    let sum = 0;
    for (const item of items) sum += item;
    return sum;
}

function main() {
    const listeners = new Set<() => void>();
    let called = 0;
    const listener = () => { called++; };
    listeners.add(listener);
    listeners.add(() => { called += 10; });
    listeners.forEach(f => f());
    assert(called == 11 && listeners.has(listener), "listeners");
    assert(listeners.delete(listener) && listeners.size == 1, "a listener removed");

    const value: any = { a: 1, b: [1, "x", null], c: { d: true, e: undefined }, s: "q\"" };
    assert(JSON.stringify(value) == "{\"a\":1,\"b\":[1,\"x\",null],\"c\":{\"d\":true},\"s\":\"q\\\"\"}", JSON.stringify(value));

    assert(total(new Set([1, 2, 3])) == 6 && total([4, 5]) == 9, "a Set as an Iterable");
    // entries that are arrays of two
    const rows = [["a", "1"], ["b", "2"]];
    assert(Object.fromEntries(rows)["b"] == "2", "fromEntries");
    console.log("ALL DONE");
}

main();
