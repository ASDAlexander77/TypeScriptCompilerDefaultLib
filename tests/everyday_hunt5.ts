// not own: JSON.parse's any read by key
// search with a string, Map and Set keys NaN and -0, localeCompare of accented letters, the default sort of functions,
// JSON.parse with a reviver (TypeScriptCompiler#1856, #1857, #1862, #1867, #1869)
function main() {
    assert("hello world".search("w") == 6 && "abc".search("z") == -1 && "a.c".search(".") == 0 && "hello".search(/l+/) == 2);

    const m = new Map<number, string>();
    m.set(NaN, "nan");
    assert(m.get(NaN) == "nan" && m.has(NaN));
    m.set(-0, "zero");
    assert(m.get(0) == "zero" && m.size == 2);
    const s = new Set<number>();
    s.add(NaN);
    s.add(0 / 0);
    assert(s.size == 1 && s.has(NaN));

    assert("éclair".localeCompare("apple") == 1 && "éclair".localeCompare("banana") == 1);
    assert(["éclair", "apple", "Zebra", "banana"].sort((a, b) => a.localeCompare(b)).join() == "apple,banana,éclair,Zebra");
    assert("resume".localeCompare("résumé") == -1 && "résumé".localeCompare("resume") == 1 && "a".localeCompare("a") == 0);
    assert("a".localeCompare("A") == -1 && "A".localeCompare("a") == 1 && "apple".localeCompare("Banana") == -1 && "Zebra".localeCompare("apple") == 1);

    let calls = "";
    const fs: Array<() => void> = [];
    fs.push(() => { calls += "a"; });
    fs.push(() => { calls += "b"; });
    fs.sort();
    fs.forEach(f => f());
    assert(calls == "ab");

    const o = JSON.parse('{"a":1,"b":2}', (k, v) => typeof v === "number" ? v * 10 : v);
    assert(o.a == 10 && o.b == 20);
    const p = JSON.parse('{"a":1,"drop":2,"c":[1,2]}', (k, v) => k === "drop" ? undefined : v);
    assert(JSON.stringify(p) == "{\"a\":1,\"c\":[1,2]}");
    const keys: string[] = [];
    JSON.parse('{"x":{"y":1},"z":[5]}', (k, v) => { keys.push(k); return v; });
    assert(keys.join("|") == "y|x|0|z|");

    print("ALL DONE");
}
