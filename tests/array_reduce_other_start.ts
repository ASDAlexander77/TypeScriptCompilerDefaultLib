// TypeScriptCompiler#2992: an accumulator with fields the elements have not: nothing is made of the first element where a
// value to start from is given (it did not compile, the accumulator being read out of an element)
type P = { g: number };
type Sum = { g: number, n: number };

function main() {
    const ps: P[] = [{ g: 1.5 }, { g: 2.25 }];
    const a = ps.reduce<Sum>((s, p) => ({ g: s.g + p.g, n: s.n + 1 }), { g: 0.5, n: 1.5 });
    assert(a.g == 4.25 && a.n == 3.5, "reduce");
    const b = ps.reduceRight<Sum>((s, p) => ({ g: p.g - s.g, n: s.n + 1 }), { g: 0.5, n: 1.5 });
    assert(b.g == -0.25 && b.n == 3.5, "reduceRight");
    assert([1.5, 2].reduce((x, y) => x + y) == 3.5, "no start");
    assert(["a", "b"].reduceRight((x, y) => x + y) == "ba", "no start, text");
    console.log("ALL DONE");
}
