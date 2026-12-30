// not own: a Set of functions is one of values it does not hold
// Functions as the keys of a Map and the elements of a Set (#243); a regular expression literal in a loop (#244): the
// thread's last patterns are kept by the address of their text, which another text may have by then
type L = (a: number) => string;

function main() {
    const seen = new Set<L>();
    const names = new Map<L, string>();
    const made: L[] = [];
    for (let i = 0; i < 50; i++) {
        const f: L = a => "f" + (a + i);
        made.push(f);
        seen.add(f);
        seen.add(f);
        names.set(f, "n" + i);
    }

    assert(seen.size == 50 && names.size == 50, "sizes");
    assert(names.get(made[7]) == "n7" && names.get(made[49]) == "n49", "get");
    assert(seen.delete(made[3]) && !seen.has(made[3]) && !seen.delete(made[3]) && seen.has(made[4]), "delete");
    assert([...names.keys()][2](1) == "f3", "order");

    let words = 0;
    for (const c of "ab, c1!") if (/\w/.test(c)) words++;
    assert(words == 4, "words");

    let hits = 0;
    for (let i = 0; i < 200; i++) {
        const source = "x" + (i % 40) + "$";
        if (new RegExp(source).test("ax" + (i % 40))) hits++;
        if (new RegExp(source).test("ax" + (i % 40) + "b")) hits += 1000;
        if (new RegExp(source, "i").test("AX" + (i % 40))) hits++;
        if (new RegExp(source).test("AX" + (i % 40))) hits += 1000;
    }

    assert(hits == 400, "hits " + hits);
    print("ALL DONE");
}

main();
