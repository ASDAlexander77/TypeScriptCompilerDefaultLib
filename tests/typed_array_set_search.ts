// set(source) of a typed array of the same elements moves the bytes at once (memmove), of any other source it
// converts each element; indexOf and includes look through 64 elements at a time and then one by one
// (TypeScriptCompilerDefaultLib#217). Both as before for every result.
function filled(n: int): Uint8Array {
    const a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = 1 + (i % 100);
    return a;
}

function searches() {
    // around the 64-element blocks, in arrays shorter, as long and longer than one
    const lengths = [0, 1, 2, 63, 64, 65, 127, 128, 129, 200, 1000];
    for (const n of lengths) {
        const a = filled(n);
        assert(a.indexOf(250) == -1 && !a.includes(250), "nothing found");
        for (const at of [0, 1, 62, 63, 64, 65, 126, 127, 128, 130, n - 2, n - 1]) {
            if (at < 0 || at >= n) continue;
            const b = filled(n);
            b[at] = 250;
            assert(b.indexOf(250) == at && b.includes(250), "found where it is");
            assert(b.indexOf(250, at) == at && b.indexOf(250, at + 1) == -1 && !b.includes(250, at + 1), "from an index");
            assert(b.indexOf(250, at - n) == at && b.indexOf(250, -n - 5) == at, "from a negative index");
            if (at + 70 < n) {
                b[at + 70] = 250;
                assert(b.indexOf(250) == at && b.indexOf(250, at + 1) == at + 70, "the first of two");
            }
        }

        assert(a.indexOf(1, n) == -1 && a.indexOf(1, n + 10) == -1, "from the end on");
    }

    // a window: its own indexes, and nothing of what is outside it
    const whole = filled(300);
    whole[10] = 250;
    whole[280] = 250;
    const window = whole.subarray(20, 270);
    assert(window.indexOf(250) == -1 && !window.includes(250), "outside the window is not searched");
    whole[150] = 250;
    assert(window.indexOf(250) == 130 && window.includes(250, 130) && !window.includes(250, 131), "an index of the window");

    // floats: NaN is found by includes alone, -0 is 0
    const f = new Float64Array(150);
    for (let i = 0; i < 150; i++) f[i] = i + 0.5;
    assert(f.indexOf(100.5) == 100 && f.indexOf(100) == -1 && f.includes(149.5), "floats");
    assert(f.indexOf(NaN) == -1 && !f.includes(NaN), "no NaN in it");
    f[140] = NaN;
    assert(f.indexOf(NaN) == -1 && f.includes(NaN) && !f.includes(NaN, 141) && f.includes(NaN, 140), "NaN");
    f[70] = 0;
    assert(f.indexOf(-0) == 70 && f.includes(-0), "-0 is 0");
    const wide = new Int32Array(100);
    wide[99] = -7;
    assert(wide.indexOf(-7) == 99 && wide.indexOf(0) == 0 && wide.indexOf(0, 99) == -1, "ints");
}

function sets() {
    // the same elements: bytes moved
    const a = new Float64Array(100);
    for (let i = 0; i < 100; i++) a[i] = i + 0.25;
    const b = new Float64Array(120);
    b.set(a, 10);
    assert(b[9] == 0 && b[10] == 0.25 && b[109] == 99.25 && b[110] == 0, "set at an offset");
    b.set(a.subarray(50, 60));
    assert(b[0] == 50.25 && b[9] == 59.25 && b[10] == 0.25, "set of a window");
    const part = b.subarray(100, 120);
    part.set(a.subarray(0, 20));
    assert(b[99] == 89.25 && b[100] == 0.25 && b[119] == 19.25, "set into a window");

    // windows of the same elements that overlap, either way round
    const c = new Int32Array(10);
    for (let i = 0; i < 10; i++) c[i] = i;
    c.set(c.subarray(0, 6), 2);
    assert(c.join(",") == "0,1,0,1,2,3,4,5,8,9", "moved up over itself");
    c.set(c.subarray(4, 10), 1);
    assert(c.join(",") == "0,2,3,4,5,8,9,5,8,9", "moved down over itself");
    c.subarray(3).set(c.subarray(0, 7));
    assert(c.join(",") == "0,2,3,0,2,3,4,5,8,9", "a window onto a window");
    c.set(c);
    assert(c.join(",") == "0,2,3,0,2,3,4,5,8,9", "onto itself");

    // other elements: converted one by one, not moved
    const singles = new Float32Array(3);
    singles[0] = 0.5; singles[1] = 3.75; singles[2] = -2.5;
    const doubles = new Float64Array(4);
    doubles.set(singles, 1);
    assert(doubles.join(",") == "0,0.5,3.75,-2.5", "float32 into float64");
    const ints = new Int32Array(4);
    ints.set(doubles);
    assert(ints.join(",") == "0,0,3,-2", "float64 into int32");
    const bytes = new Uint8Array(4);
    bytes.set(ints);
    assert(bytes.join(",") == "0,0,3,254", "int32 into bytes");
    const words = new Uint16Array(4);
    words.set(bytes);
    assert(words.join(",") == "0,0,3,254", "bytes into uint16");
    const signed = new Int8Array(4);
    signed.set(bytes);
    assert(signed.join(",") == "0,0,3,-2", "bytes into int8");
    doubles.set([9, 8]);
    assert(doubles.join(",") == "9,8,3.75,-2.5", "an array");
    const clamped = new Uint8ClampedArray(2);
    clamped[0] = 300; clamped[1] = 7;
    bytes.set(clamped, 2);
    assert(bytes.join(",") == "0,0,255,7", "a clamped array into bytes");

    // two kinds of window on one buffer (-mm=own has no typed array over an ArrayBuffer)
    if (__MEMORY_MODEL__ != "own") {
        const buffer = new ArrayBuffer(16);
        const asBytes = new Uint8Array(buffer);
        const asWords = new Uint16Array(buffer);
        for (let i = 0; i < 16; i++) asBytes[i] = i + 1;
        asWords.set(asBytes.subarray(0, 4), 2);
        assert(asBytes.join(",") == "1,2,3,4,1,0,2,0,3,0,4,0,13,14,15,16", "bytes into words of the same buffer");
    }

    // what does not fit, and nothing
    let thrown = 0;
    try { b.set(a, 21); } catch (e) { thrown++; }
    try { c.set(c.subarray(0, 5), 6); } catch (e) { thrown++; }
    assert(thrown == 2, "a source that does not fit throws");
    c.set(c.subarray(5, 5), 10);
    c.set(new Int32Array(0));
    assert(c.join(",") == "0,2,3,0,2,3,4,5,8,9", "an empty source writes nothing");
}

function main() {
    searches();
    sets();
    console.log("ALL DONE");
}
main();
