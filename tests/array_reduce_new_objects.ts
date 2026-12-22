// reduce and reduceRight whose callback returns a new object each time (TypeScriptCompiler#2070: under -mm=own the error
// was inside the library)
type Pt = { x: number; y: number };

class C {
    constructor(public n: number) {}
}

function add(a: Pt, b: Pt): Pt {
    return { x: a.x + b.x, y: a.y + b.y };
}

function main() {
    const pts: Pt[] = [{ x: 1, y: 2 }, { x: 3, y: 4 }];
    const sum = pts.reduce((acc, p) => add(acc, p), { x: 0, y: 0 });
    assert(sum.x == 4 && sum.y == 6, "objects");
    const back = pts.reduceRight((acc, p) => add(acc, p), { x: 1, y: 1 });
    assert(back.x == 5 && back.y == 7, "objects, from the right");
    assert(pts.length == 2 && pts[1].y == 4, "the array stays as it was");

    const c = [1, 2, 3].reduce((acc, x) => new C(acc.n * 10 + x), new C(0));
    assert(c.n == 123, "class instances");
    const r = [1, 2, 3].reduceRight((acc, x) => new C(acc.n * 10 + x), new C(0));
    assert(r.n == 321, "class instances, from the right");

    const doubled = [1, 2].reduce((acc, x) => [...acc, x * 2], <number[]>[]);
    assert(doubled.length == 2 && doubled[1] == 4, "arrays");
    assert(["a", "b"].reduce((acc, x) => acc + x, "") == "ab", "strings");
    assert(["a", "b"].reduceRight((acc, x) => acc + x, "-") == "-ba", "strings, from the right");

    const holes: (number | null)[] = [1, 2];
    assert(holes.reduce((acc: number | null, x) => acc == null ? 100 : acc + (x ?? 0), <number | null>null) == 102, "null given");

    console.log("ALL DONE");
}
