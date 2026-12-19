// Promise.all, race, any and allSettled take any iterable, as in JavaScript: an array, a Set, a Map's values, a generator
// (TypeScriptCompiler#1910: a Set or a generator was "cast ... to array type is not supported").
function* gen() {
    yield Promise.resolve(1);
    yield Promise.resolve(2);
}

async function twice(n: number) {
    return n * 2;
}

async function main() {
    const fromSet = await Promise.all(new Set([Promise.resolve(1), Promise.resolve(2)]));
    assert(fromSet.length == 2 && fromSet[0] == 1 && fromSet[1] == 2, "all of a Set");

    assert((await Promise.race(gen())) == 1, "race of a generator");
    assert((await Promise.any(gen())) == 1, "any of a generator");

    const settled = await Promise.allSettled(gen());
    assert(settled.length == 2 && settled[1].status == "fulfilled" && settled[1].value == 2, "allSettled of a generator");

    const m = new Map<string, number>([["a", 1], ["b", 2]]);
    assert((await Promise.all(m.values())).length == 2, "all of a Map's values");

    const fromArray = await Promise.all([twice(1), twice(2), twice(3)]);
    assert(fromArray.join(",") == "2,4,6", "all of an array");
    assert((await Promise.race([twice(5), twice(6)])) == 10, "race of an array");

    const none: number[] = [];
    assert((await Promise.all(none)).length == 0, "all of an empty array");
    print("ALL DONE");
}
