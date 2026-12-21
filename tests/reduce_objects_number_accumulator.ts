// reduce and reduceRight of objects to a number, a string or a fresh array (TypeScriptCompiler#2040): the branch for
// integer elements given to a function of numbers (#1712) is made only where the elements and the accumulator may be
// numbers - under -mm=own its `<any>` of an object element was refused inside the library.
type Shape = { kind: "sq"; s: number } | { kind: "rect"; w: number; h: number };
interface Item {
    cat: string;
    qty: number;
}

function add(a: number, b: number): number {
    return a + b;
}

function main() {
    const shapes: Shape[] = [{ kind: "sq", s: 2 }, { kind: "rect", w: 2, h: 3 }];
    assert(shapes.reduce((a, s) => a + (s.kind == "sq" ? s.s * s.s : s.w * s.h), 0) == 10, "union of shapes");
    assert(shapes.reduceRight((a, s) => a + s.kind.length, 0) == 6, "reduceRight");

    const items: Item[] = [{ cat: "a", qty: 3 }, { cat: "b", qty: 1 }];
    assert(items.reduce((s, it) => s + it.qty, 0) == 4 && items.reduce((s, it) => s + it.cat, "") == "ab", "interface");
    assert([1, 2].reduce((acc: number[], x) => [...acc, x * 2], []).join(",") == "2,4", "numbers to a fresh array");

    // (#1712 still: integers to a function of numbers)
    assert([1, 2, 3].reduce(add) == 6 && [1, 2].reduceRight(add) == 3 && [1.5, 2].reduce(add) == 3.5, "integers");
    const mixed: (number | string)[] = [1, "a"];
    assert(mixed.reduce((a, x) => a + "" + x) == "1a", "a union with numbers");
    print("ALL DONE");
}
