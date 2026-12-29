// reduce / reduceRight of a typed array with no initial value start from an element, a number: a result of another
// type that holds one starts from it too, and one that can't throws a TypeError. Nothing was returned (#241)
// (the arrow functions given for a string have types: TypeScriptCompiler#2716)
function throwCount(ints: Int32Array, clamped: Uint8ClampedArray): number {
    let count = 0;
    try { ints.reduce<string>((s: string, x: int) => s + x); } catch (e) { if (e instanceof TypeError) count++; }
    try { ints.reduceRight<string>((s: string, x: int) => s + x); } catch (e) { if (e instanceof TypeError) count++; }
    try { clamped.reduce<string>((s: string, x: number) => s + x); } catch (e) { if (e instanceof TypeError) count++; }
    try { clamped.reduceRight<string>((s: string, x: number) => s + x); } catch (e) { if (e instanceof TypeError) count++; }
    return count;
}

function add(x: int, y: int): int { return x + y; }

function main() {
    const ints = new Int32Array([1, 2, 4]);
    const clamped = new Uint8ClampedArray([1, 2, 4]);

    assert(ints.reduce<string>((s: string, x: int) => s + x, "") == "124", "a string to start from");
    assert(clamped.reduceRight<string>((s: string, x: number) => s + x, "") == "421", "a string to start from, from the right");

    assert(throwCount(ints, clamped) == 4, "a string has no first value to start from");

    assert(ints.reduce<number | undefined>((s, x) => (s ?? 100) - x) === -5, "a number or undefined");
    assert(ints.reduceRight<number | undefined>((s, x) => (s ?? 100) - x) === 1, "a number or undefined, from the right");
    assert(clamped.reduce<number | undefined>((s, x) => (s ?? 100) - x) === -5, "clamped, a number or undefined");
    assert(clamped.reduceRight<number | undefined>((s, x) => (s ?? 100) - x) === 1, "clamped, from the right");

    assert(ints.reduce(add) == 7 && ints.reduceRight(add) == 7, "integers");
    assert(ints.reduce((s, x) => s + x) == 7 && clamped.reduce((s, x) => s + x) == 7, "numbers");
    assert(new BigInt64Array([1n, 2n]).reduce((s, x) => s + x) == 3n, "bigints");
    print("ALL DONE");
}
