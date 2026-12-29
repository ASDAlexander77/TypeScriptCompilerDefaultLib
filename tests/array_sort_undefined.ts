// sort() puts the undefined elements last and does not give them to the comparison, as in JavaScript (#236); without a
// comparison each element's text is made once (#234): numbers, booleans, objects and mixed ones by their texts
class Named {
    name: string;
    constructor(name: string) { this.name = name; }
    toString(): string { return this.name; }
}

const shown = (x: number | undefined) => x === undefined ? "u" : "" + x;

function main() {
    const a: (number | undefined)[] = [3, undefined, 1, undefined, 2];
    a.sort();
    assert(a.map(shown).join() == "1,2,3,u,u", a.map(shown).join());

    const b: (number | undefined)[] = [undefined, 3, undefined, 1, 20, undefined];
    let given = 0;
    b.sort((x, y) => { if (x === undefined || y === undefined) given++; return (y ?? 0) - (x ?? 0); });
    assert(b.map(shown).join() == "20,3,1,u,u,u" && given == 0, b.map(shown).join() + " " + given);

    const c: (string | undefined)[] = ["z", undefined, "a", "w"];
    c.sort();
    assert(c.map(x => x === undefined ? "u" : x).join() == "a,w,z,u", "texts");

    const none: (number | undefined)[] = [undefined, undefined];
    none.sort();
    assert(none.length == 2 && none[0] === undefined, "only undefined");

    const sorted = ([5, undefined, 4] as (number | undefined)[]).toSorted();
    assert(sorted.map(shown).join() == "4,5,u", "toSorted");

    // null is not undefined: it sorts by its text
    const d: (string | null)[] = ["z", null, "a"];
    d.sort();
    assert(d[0] == "a" && d[1] === null && d[2] == "z", "null");

    const n: number[] = [10, 9, 1, -1, -10, 0.5, 1e21, NaN, 5, Infinity];
    n.sort();
    assert(n.join() == "-1,-10,0.5,1,10,1e+21,5,9,Infinity,NaN", n.join());

    const flags = [true, false, true, false];
    flags.sort();
    assert(flags.join() == "false,false,true,true", flags.join());

    const mixed: (string | number)[] = ["b", 10, "a", 9, "10"];
    mixed.sort();
    assert(mixed.join() == "10,10,9,a,b" && typeof mixed[1] == "string", mixed.join());

    const named = [new Named("c"), new Named("a"), new Named("b")];
    named.sort();
    assert(named.map(x => x.name).join() == "a,b,c", "objects");

    // many, equal ones in the order they came
    const pairs: number[] = [];
    for (let i = 0; i < 3000; i++) pairs.push((i * 7919) % 500);
    pairs.sort();
    for (let i = 1; i < pairs.length; i++) assert("" + pairs[i - 1] <= "" + pairs[i], "in order");
    print("ALL DONE");
}

main();
