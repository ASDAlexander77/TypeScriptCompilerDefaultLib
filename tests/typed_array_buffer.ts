// not own: the buffer owns its bytes alone there, and a typed array over one is refused
// The buffer of a typed array (TypeScriptCompiler#2289): the same one each time, shared with its subarrays and with every view
// made over it, whether the array was made of values, of a length or over a buffer.
function check(ok: boolean, what: string) {
    if (!ok) throw new Error(what);
}

function main() {
    const u = new Uint8Array([1, 2, 255]);
    check(u.buffer.byteLength == 3, "byteLength");
    check(u.byteOffset == 0, "byteOffset");
    check(u.buffer === u.buffer, "the same buffer");
    const tail = new Uint8Array(u.buffer, 1, 2);
    check(tail.join() == "2,255", "a view of the buffer");
    u[1] = 7;
    check(tail[0] == 7, "a write through the array");
    tail[1] = 9;
    check(u[2] == 9, "a write through the view");

    const f = new Float32Array(2);
    f[1] = 1.5;
    const bytes = new Uint8Array(f.buffer);
    check(bytes.length == 8 && bytes[7] == 63, "the bytes of a float");
    check(new DataView(f.buffer).getFloat32(4, true) == 1.5, "a DataView of it");

    const all = new Int16Array([1, 2, 3, 4]);
    const part = all.subarray(1, 3);
    check(part.byteOffset == 2 && part.length == 2, "a subarray's place");
    check(part.buffer === all.buffer, "a subarray's buffer");
    part[0] = 20;
    check(all[1] == 20, "a write through a subarray");
    check(new Int16Array(part.buffer).join() == "1,20,3,4", "all of a subarray's buffer");

    const made = new ArrayBuffer(8);
    const over = new Uint32Array(made, 4);
    check(over.buffer === made && over.byteOffset == 4, "the buffer it was given");

    const copy = new Uint8Array(u);
    copy[0] = 100;
    check(u[0] == 1 && copy.buffer !== u.buffer, "a copy has its own");
    check(new Uint8ClampedArray([300, -5]).buffer.byteLength == 2, "a clamped array's");

    print("ALL DONE");
}
main();
