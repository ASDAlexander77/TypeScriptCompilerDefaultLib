// reduce / reduceRight given `undefined` as the initial value (`reduce<T | undefined>(f, undefined)`): it is the first
// accumulator, the function called for every element, and an empty array gives it back (TypeScriptCompiler#1985).
function main() {
    const m = [3, 7, 5].reduce<number | undefined>((acc, x) => acc === undefined || x > acc ? x : acc, undefined);
    assert(m == 7, "max by");
    const e = ([] as number[]).reduce<number | undefined>((acc, x) => x, undefined);
    assert(e === undefined, "empty: the initial value");
    let calls = 0;
    [1, 2, 3].reduce<number | undefined>((acc, x) => { calls++; return x; }, undefined);
    assert(calls == 3, "called for every element");
    assert(["a", "b"].reduceRight<string | undefined>((acc, x) => (acc ?? "") + x, undefined) == "ba", "reduceRight");
    assert([1, 2, 3].reduce((a, b) => a + b) == 6 && ["x", "y"].reduce((a, b) => a + b) == "xy", "with none given");
    print("ALL DONE");
}
