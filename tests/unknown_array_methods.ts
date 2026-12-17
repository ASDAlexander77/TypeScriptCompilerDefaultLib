// not own
// The methods of an array of a value known to hold one by Array.isArray (TypeScriptCompiler#1707)

const deep = (x: unknown): number => Array.isArray(x) ? 1 + Math.max(0, ...x.map(deep)) : 0;

function count(x: unknown) {
    if (!Array.isArray(x)) return -1;
    let n = 0;
    x.forEach(y => { n++; });
    return n;
}

function joined(x: any) {
    if (Array.isArray(x)) {
        return x.join("-");
    }

    return "no";
}

function strings(x: unknown): string[] {
    return Array.isArray(x) ? x.filter(y => typeof y === "string").map(y => y as string) : [];
}

function flat(x: unknown): unknown[] {
    return Array.isArray(x) ? x.flatMap(flat) : [x];
}

function field(o: { v: unknown }) {
    return Array.isArray(o.v) ? o.v.map(y => 1).length : 0;
}

function main() {
    assert(deep([1, [2, [3]]]) == 3 && deep(1) == 0 && deep([]) == 1, "map, calling itself");
    assert(count([1, 2]) == 2 && count("ab") == -1 && count(["a", "b", "c"]) == 3, "after a return");
    assert(joined([1, 2]) == "1-2" && joined("a") == "no" && joined(["a", "b"]) == "a-b", "join of an any");
    assert(strings(["a", 1, "b"]).join() == "a,b" && strings(5).length == 0, "filter");
    assert(flat([1, [2, [3, 4]]]).length == 4, "flatMap");
    assert(field({ v: [1, 2] }) == 2 && field({ v: 1 }) == 0, "a field");

    const held: any = [1, 2];
    const boxes = held as any[];
    assert(boxes.length == 2 && boxes[1] === 2, "an array of numbers as any[]");

    const none: any = null;
    assert((none as any[]) == null, "null as any[]");

    let changing: unknown = [1, 2];
    if (Array.isArray(changing)) {
        const twice = (changing: number[]) => changing.map(y => y * 2);
        assert(twice([4])[0] == 8 && changing.map(y => 1).length == 2, "a parameter of the name");
    }

    const same: any[] = [1, "a"];
    const box: any = same;
    (box as any[]).push(true);
    assert(same.length == 3, "an any[] is itself");
}

main();
print("ALL DONE");
