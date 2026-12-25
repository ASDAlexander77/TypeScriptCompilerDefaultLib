// not own: the buffer owns its bytes alone there, and a typed array over one is refused
// Two windows of one ArrayBuffer share its bytes, so set from one to the other copies first
// (TypeScriptCompilerDefaultLib#202)
function main() {
    const buffer = new ArrayBuffer(16);
    const all = new Uint8Array(buffer);
    const middle = new Uint8Array(buffer, 4, 8);
    for (let i = 0; i < 16; i++) all[i] = i;
    all.set(middle, 6);
    assert(all.join(",") == "0,1,2,3,4,5,4,5,6,7,8,9,10,11,14,15", "set of a window of the same buffer, moved up");
    all.set(middle, 2);
    assert(all.join(",") == "0,1,4,5,4,5,6,7,8,9,8,9,10,11,14,15", "and moved down");

    console.log("ALL DONE");
}
