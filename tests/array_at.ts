// at: a negative index counts from the end (it read before the array), and there may be no element
function main() {
    const n = [1, 2, 3];
    assert(n.at(-1) == 3 && n.at(-3) == 1 && n.at(0) == 1, "numbers");
    assert(n.at(3) === undefined && n.at(-4) === undefined, "none");
    const s = ["a", "b"];
    assert(s.at(-1) == "b" && s.at(1) == "b", "strings");
    const o = [{ v: 1 }, { v: 2 }];
    assert(o.at(-1)!.v == 2, "objects");
    const empty: string[] = [];
    assert(empty.at(-1) === undefined, "empty");
    assert(new Array<string>("x", "y").at(-1) == "y", "the Array class");
    assert("abc".at(-1) == "c", "a string");
    print("ALL DONE");
}
