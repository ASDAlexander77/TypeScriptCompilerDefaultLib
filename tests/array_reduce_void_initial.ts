// not own
// An accumulator of `undefined` itself - a promise of nothing - is an initial value given: the function is called for
// every element from the first (TypeScriptCompiler#1949). It started from the first element as if none had been given,
// so sequential async steps skipped the first.
async function main() {
    const seq: number[] = [];
    await [1, 2, 3].reduce(async (p, x) => {
        await p;
        seq.push(x);
    }, Promise.resolve());
    assert(seq.join() == "1,2,3");

    // with no initial value, and with one, as before
    assert([1, 2, 3].reduce((a, b) => a + b) == 6);
    assert([1, 2, 3].reduce((a, b) => a + b, 10) == 16);
    const xs: (number | undefined)[] = [1, undefined, 3];
    assert(xs.reduce((a, b) => (a ?? 0) + (b ?? 0)) == 4);
    print("ALL DONE");
}
