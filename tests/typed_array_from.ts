// the static of, from and BYTES_PER_ELEMENT of typed arrays (TypeScriptCompiler#1675)
function main() {
    const f = Float64Array.from([1.5, 2.5]);
    assert(f.length == 2 && f[1] == 2.5 && f.reduce((a, b) => a + b, 0) == 4);
    const u = Uint8Array.of(1, 2, 300);
    assert(u.length == 3 && u[0] == 1 && u[2] == 44);
    const xs: number[] = [1, 2, 3];
    const i = Int32Array.from(xs, (x, n) => x * 10 + n);
    assert(i.join() == "10,21,32" && Int16Array.from([]).length == 0);
    assert(Uint8Array.BYTES_PER_ELEMENT == 1 && Float32Array.BYTES_PER_ELEMENT == 4 && f.BYTES_PER_ELEMENT == 8);
    print("ALL DONE");
}

main();
