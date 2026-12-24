// set(source, offset) copies straight into the window when the two share no elements, and by way of a copy when they
// do: a subarray of the same elements, the array a typed array was made of, two windows of one buffer
// (TypeScriptCompilerDefaultLib#202). And new Uint8Array(n) is n zeros, fill writes its range alone
function main() {
    const a = new Float64Array(8);
    for (let i = 0; i < 8; i++) a[i] = i + 1;
    const b = new Float64Array(8);
    b.set(a);
    assert(b.join(",") == "1,2,3,4,5,6,7,8", "set of another typed array");
    b[0] = 100;
    assert(a[0] == 1, "the two share nothing after it");

    // the two overlap, either way
    a.set(a.subarray(0, 4), 2);
    assert(a.join(",") == "1,2,1,2,3,4,7,8", "set of its own subarray, moved up");
    a.set(a.subarray(4, 8), 2);
    assert(a.join(",") == "1,2,3,4,7,8,7,8", "set of its own subarray, moved down");
    const part = a.subarray(2, 6);
    part.set(a.subarray(0, 4));
    assert(a.join(",") == "1,2,1,2,3,4,7,8", "a subarray set from another subarray");

    // an array, converted as each element is written
    const u = new Uint8Array(6);
    u.set([1, 2, 300], 1);
    assert(u.join(",") == "0,1,2,44,0,0", "set of an array, at an offset, wrapped to a byte");

    // the array a typed array was made of
    const plain = [1.5, 2.5, 3.5, 4.5];
    const f = new Float64Array(plain);
    f.set(plain, 0);
    assert(f.join(",") == "1.5,2.5,3.5,4.5", "set of the array it was made of");

    // another element type
    const i16 = new Int16Array(4);
    i16.set(new Uint8Array([250, 251, 252]), 1);
    assert(i16.join(",") == "0,250,251,252", "set of bytes into 16-bit elements");
    const f32 = new Float32Array(3);
    f32.set(new Int8Array([-1, 2, -3]));
    assert(f32.join(",") == "-1,2,-3", "set of integers into floats");

    // Uint8ClampedArray: clamped and rounded on the way in
    const c = new Uint8ClampedArray(4);
    c.set([300, -5, 1.5], 1);
    assert(c.join(",") == "0,255,0,2", "set of an array into a clamped array");
    c.set(c.subarray(1, 3), 0);
    assert(c.join(",") == "255,0,0,2", "set of its own subarray");
    const f2 = new Float64Array(3);
    f2.set(c.subarray(0, 3));
    assert(f2.join(",") == "255,0,0", "set of a clamped array into floats");
    c.set(new Float64Array([9.5, 400]), 2);
    assert(c.join(",") == "255,0,10,255", "set of floats into a clamped array");

    // the bounds
    let thrown = false;
    try {
        u.set([1, 2, 3], 5);
    } catch (e) {
        thrown = true;
    }

    assert(thrown, "past the end is a RangeError");
    assert(u.join(",") == "0,1,2,44,0,0", "and nothing is written");
    u.set([], 6);
    u.set(new Uint8Array(0), 6);
    assert(u.join(",") == "0,1,2,44,0,0", "nothing set at the end");

    // n zeros
    for (let round = 0; round < 50; round++) {
        const zeros = new Uint8Array(1000 + round);
        let sum = 0;
        for (let i = 0; i < zeros.length; i++) sum += zeros[i];
        assert(sum == 0, "new Uint8Array(n) is zeros");
        zeros.fill(255);
        const numbers = new Float64Array(100 + round);
        for (let i = 0; i < numbers.length; i++) sum += numbers[i];
        assert(sum == 0, "new Float64Array(n) is zeros");
        numbers.fill(1.5);
    }

    // a copy of another one
    const copy = new Float64Array(a.subarray(2, 5));
    assert(copy.join(",") == "1,2,3", "a copy of a subarray");
    copy[0] = 50;
    assert(a[2] == 1, "which shares nothing with it");

    // fill: its range alone, the ends counted from the end when negative, and clamped
    const filled = new Int32Array(8);
    filled.fill(7);
    assert(filled.join(",") == "7,7,7,7,7,7,7,7", "fill of all");
    filled.fill(1, 2, 4);
    assert(filled.join(",") == "7,7,1,1,7,7,7,7", "fill of a range");
    filled.fill(2, -2);
    assert(filled.join(",") == "7,7,1,1,7,7,2,2", "fill from a negative start");
    filled.fill(3, -100, -6);
    assert(filled.join(",") == "3,3,1,1,7,7,2,2", "fill of clamped ends");
    filled.fill(4, 5, 100);
    assert(filled.join(",") == "3,3,1,1,7,4,4,4", "fill past the end stops at it");
    filled.fill(9, 6, 2);
    assert(filled.join(",") == "3,3,1,1,7,4,4,4", "an empty range fills nothing");
    const window = filled.subarray(2, 5);
    window.fill(0);
    assert(filled.join(",") == "3,3,0,0,0,4,4,4", "fill of a subarray stays in its window");
    window.fill(8, 1, 100);
    assert(filled.join(",") == "3,3,0,8,8,4,4,4", "and its ends are the window's");

    console.log("ALL DONE");
}
