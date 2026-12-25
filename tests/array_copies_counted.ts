// slice, concat and fill copy with loops counted from 0 (TypeScriptCompilerDefaultLib#204): every start and end, in
// range, negative and past the end, against a loop written out; elements that are values, strings and objects
class Item {
    constructor(public id: number) {
    }
}

function expectedSlice(a: number[], start: number, end: number): number[] {
    const length = a.length;
    let from = start < 0 ? Math.max(length + start, 0) : Math.min(start, length);
    let to = end < 0 ? Math.max(length + end, 0) : Math.min(end, length);
    const result: number[] = [];
    for (let i = from; i < to; i++) result.push(a[i]);
    return result;
}

function same(a: number[], b: number[]): boolean {
    if (a.length != b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] != b[i]) return false;
    return true;
}

function main() {
    const numbers: number[] = [];
    for (let i = 0; i < 12; i++) numbers.push(i * 1.5);

    let checked = 0;
    for (let start = -15; start <= 15; start++) {
        for (let end = -15; end <= 15; end++) {
            assert(same(numbers.slice(start, end), expectedSlice(numbers, start, end)), "slice(start, end)");
            checked++;
        }

        assert(same(numbers.slice(start), expectedSlice(numbers, start, 12)), "slice(start)");
    }

    assert(checked == 961, "every pair");
    assert(same(numbers.slice(), numbers), "slice()");
    assert(numbers.length == 12 && numbers[11] == 16.5, "the array itself is as it was");

    const empty: number[] = [];
    assert(empty.slice().length == 0 && empty.slice(1, 5).length == 0 && empty.concat(empty).length == 0, "of an empty array");

    // a long one, and one element
    const long: number[] = [];
    for (let i = 0; i < 1000; i++) long.push(i);
    const part = long.slice(10, 500);
    assert(part.length == 490 && part[0] == 10 && part[489] == 499, "490 of 1000");
    assert(long.slice(999).length == 1 && long.slice(999)[0] == 999, "the last one");
    part[0] = -1;
    assert(long[10] == 10, "the slice is a copy");

    // strings and objects: the copy holds the same texts and the same objects
    const words = ["alpha", "beta", "gamma", "delta", "epsilon"];
    const some = words.slice(1, 4);
    assert(some.length == 3 && some[0] == "beta" && some[2] == "delta", "strings");
    assert(words.concat(some, ["z"]).join(" ") == "alpha beta gamma delta epsilon beta gamma delta z", "concat of strings");

    // concat: no part, one, several, empty ones between
    assert(same(numbers.concat(), numbers), "concat()");
    const none: number[] = [];
    const both = numbers.concat(none, [100, 200], [], [300]);
    assert(both.length == 15 && both[11] == 16.5 && both[12] == 100 && both[13] == 200 && both[14] == 300, "concat of several");
    const twice = long.concat(long);
    assert(twice.length == 2000 && twice[999] == 999 && twice[1000] == 0 && twice[1999] == 999, "concat of a long one with itself");
    assert(numbers.length == 12, "concat leaves the array");

    // fill: the whole, a range, negative ends, nothing
    const filled: number[] = [];
    filled.length = 1000;
    filled.fill(7);
    let sum = 0;
    for (const v of filled) sum += v;
    assert(sum == 7000, "fill of all");
    const some2 = [1, 2, 3, 4, 5, 6];
    some2.fill(0, 2, 4);
    assert(some2.join() == "1,2,0,0,5,6", "fill of a range");
    some2.fill(9, -2);
    assert(some2.join() == "1,2,0,0,9,9", "fill from a negative start");
    some2.fill(8, 4, 2);
    assert(some2.join() == "1,2,0,0,9,9", "fill of an empty range");
    some2.fill(5, -100, 1);
    assert(some2.join() == "5,2,0,0,9,9", "fill from before the start");
    const texts = ["a", "b", "c"];
    texts.fill("x", 1);
    assert(texts.join("") == "axx", "fill of strings");

    if (__MEMORY_MODEL__ != "own") {
        const items = [new Item(1), new Item(2), new Item(3), new Item(4)];
        const tail = items.slice(2);
        assert(tail.length == 2 && tail[0] === items[2] && tail[1].id == 4, "objects are shared, not copied");
        const all = items.concat(tail);
        assert(all.length == 6 && all[4] === items[2], "concat of objects");
    }

    console.log("ALL DONE");
}
main();
