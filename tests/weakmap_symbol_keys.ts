// gc only: WeakMap is built on the collector's weak links.
// A symbol is a WeakMap key, found again by each box of it, and told apart from another of the same description
// (TypeScriptCompiler#1908)
function main() {
    const k = Symbol("k");
    const w = new WeakMap<any, number>([[k, 0]]);
    assert(w.get(k) == 0 && w.has(k));

    const a = Symbol("a");
    const b = Symbol("a");
    w.set(a, 1);
    w.set(b, 2);
    assert(w.get(a) == 1 && w.get(b) == 2 && !w.has(Symbol("a")));
    assert(w.delete(a) && !w.has(a) && w.get(b) == 2);

    print("ALL DONE");
}
