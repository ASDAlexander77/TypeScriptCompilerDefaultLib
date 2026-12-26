// A Float32Array's element is a number where it is read, as in JavaScript: in the callbacks of its methods and in
// what find and at give (TypeScriptCompiler#2553, #2560). `v * v` of a callback was rounded to single precision.
// The values are Node's.
function main() {
    const f = new Float32Array([0.1, 0.2, 0.3, 0.7]);

    let s: number = 0;
    f.forEach(v => { s += v * v; });
    assert(s == 0.6299999919533732, "forEach");
    assert(f.reduce((a, v) => a + v * v, 0) == 0.6299999919533732, "reduce");
    assert(f.reduceRight((a, v) => a + v * v, 0) == 0.6299999919533732, "reduceRight");
    assert(f.reduce((a, v) => a + v) == 1.3000000044703484, "reduce with no first value");

    assert(f.some(v => v * 3 == 0.30000000447034836), "some");
    assert(f.every(v => v * 10 > 1), "every");
    assert(f.find(v => v * 3 > 0.5) == 0.20000000298023224, "find");
    assert(f.findLast(v => v * 3 < 1) == 0.30000001192092896, "findLast");
    assert(f.findIndex(v => v * 10 == 2.0000000298023224) == 1, "findIndex");
    assert(f.findLastIndex(v => v * 10 == 2) == -1, "findLastIndex");
    assert(f.filter(v => v * 10 > 2.5).length == 2, "filter");

    // what is found and what at gives is a number too
    const found = f.find(v => v > 0.25);
    assert(found! * 10 == 3.0000001192092896, "find's result");
    assert(f.at(1)! * 10 == 2.0000000298023224 && f.at(-1) == 0.699999988079071 && f.at(9) == undefined, "at");

    // what map gives is stored as a float
    assert(f.map(v => v * 0.1)[3] == 0.07000000029802322, "map");

    // the other kinds as before
    const i = new Int32Array([1, 2, 3]);
    assert(i.reduce((a, v) => a + v * v, 0) == 14 && i.find(v => v > 1) == 2 && i.at(-1) == 3 && i.map(v => v * 2)[2] == 6, "ints");
    const d = new Float64Array([0.1, 0.2]);
    let t: number = 0;
    d.forEach(v => { t += v * v; });
    assert(t == 0.05000000000000001 && d.find(v => v > 0.1) == 0.2 && d.at(0) == 0.1, "doubles");
    const b = new BigInt64Array([5n, 7n]);
    assert(b.reduce((a, v) => a + v) == 12n && b.find(v => v > 5n) == 7n, "bigints");

    print("ALL DONE");
}
main();
