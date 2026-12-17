// A callback is given the array third, as JavaScript gives it, and a Set's the value twice (TypeScriptCompiler#1648)
function main() {
    const xs = [3, 4];
    let log = "";
    xs.forEach((v, i, a) => { log += v + ":" + i + ":" + a.length + " "; });
    assert(log == "3:0:2 4:1:2 ");
    assert(xs.map((v, i, a) => v + a[a.length - 1 - i]).join() == "7,7");
    assert([1, 1, 2, 3, 3].filter((v, i, a) => a.indexOf(v) == i).join() == "1,2,3");
    assert(xs.some((v, i, a) => i == a.length - 1));
    assert(xs.every((v, i, a) => i < a.length));
    assert(xs.find((v, i, a) => i == a.length - 1) == 4);
    assert(xs.findIndex((v, i, a) => i == a.length - 1) == 1);
    assert(xs.findLast((v, i, a) => i < a.length) == 4);
    assert(xs.findLastIndex((v, i, a) => i < a.length) == 1);
    assert(xs.flatMap((v, i, a) => [v, a.length]).join() == "3,2,4,2");
    assert(["a", "b"].map((s, i, a) => s + a.length).join() == "a2,b2");

    const ints = new Int32Array([5, 6]);
    let sum = 0;
    ints.forEach((v, i, a) => { sum += v * a.length; });
    assert(sum == 22);
    assert(ints.map((v, i, a) => v + a[0]).join() == "10,11");
    const bytes = new Uint8ClampedArray([1, 2]);
    assert(bytes.filter((v, i, a) => i == a.length - 1).join() == "2");

    log = "";
    new Set<string>(["s", "t"]).forEach((v, k, set) => { log += v + k + set.size; });
    assert(log == "ss2tt2");

    // one that takes fewer, as before
    const twice = (v: number) => v * 2;
    assert(xs.map(twice).join() == "6,8");
    print("ALL DONE");
}

main();
