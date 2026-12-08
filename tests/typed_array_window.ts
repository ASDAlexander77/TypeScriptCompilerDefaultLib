// A TypedArray's window (subarray) reads and writes the elements it shares at first + index, and outside the
// window a read gives 0 and a write is dropped: the checks TypedArray.get/set make before they read or write
// the element through __loadInside/__storeInside (GitHub #1144 item 5)
function main() {
    const all = new Float32Array(8);
    const sub = all.subarray(2, 6);
    for (let i = 0; i < sub.length; i++) sub[i] = i + 1;
    assert(all[2] == 1 && all[5] == 4 && all[1] == 0 && all[6] == 0, "subarray writes land at first + i");

    sub[4] = 99;
    sub[-1] = 99;
    assert(all[6] == 0 && all[1] == 0, "outside the window: dropped");
    assert(sub[4] == 0 && sub[-1] == 0, "outside the window: reads 0");

    const i32 = new Int32Array(3);
    i32[1] = -7;
    assert(i32[1] == -7 && i32[0] == 0, "Int32Array");

    const f64 = new Float64Array(2);
    f64[1] = 0.25;
    assert(f64[1] == 0.25, "Float64Array");

    const u8 = new Uint8Array(1);
    u8[0] = 300;
    assert(u8[0] == 44, "Uint8Array wraps");

    const lengths = [new Int8Array(2).length, new Uint16Array(2).length, new Int32Array(2).length, new Float64Array(2).length];
    assert(lengths.join() == "2,2,2,2", "lengths");

    const empty = new Float32Array(0);
    assert(empty.length == 0 && empty[0] == 0, "an empty one reads 0");
    empty[0] = 5;
    assert(empty.length == 0, "an empty one drops a write");

    console.log("ALL DONE");
}
