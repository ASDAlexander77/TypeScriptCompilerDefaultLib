// not own
// structuredClone of a Map, a Set, a Date, a Record, and of values that may be missing (TypeScriptCompiler#1718)

interface Address { city: string; zip?: string; lines: string[]; }

type Item = { name: string; note?: string; parent: string[] | null; size: number | string };

function main() {
    const m = new Map<string, number[]>();
    m.set("a", [1]);
    const m2 = structuredClone(m);
    m2.get("a")!.push(2);
    m2.set("b", []);
    assert(m.size == 1 && m2.size == 2 && m.get("a")!.length == 1 && m2.get("a")!.length == 2, "a Map");

    const s = new Set<number>([1, 2]);
    const s2 = structuredClone(s);
    s2.add(3);
    assert(s.size == 2 && s2.size == 3 && s2.has(1), "a Set");

    const d = new Date(1000);
    const d2 = structuredClone(d);
    assert(d2.getTime() == d.getTime(), "a Date");

    const r: Record<string, { n: number }> = { x: { n: 1 } };
    const r2 = structuredClone(r);
    r2["x"].n = 2;
    assert(r["x"].n == 1 && r2["x"].n == 2, "a Record");

    const items: Item[] = [{ name: "i", parent: null, size: 1 }, { name: "j", note: "n", parent: ["p"], size: "big" }];
    const items2 = structuredClone(items);
    items2[1].parent!.push("q");
    assert(items2[0].note === undefined && items2[1].note == "n", "an optional field");
    assert(items2[0].parent === null && items[1].parent!.length == 1 && items2[1].parent!.length == 2, "an array or null");
    assert(items2[0].size === 1 && items2[1].size === "big", "a union");

    const address: Address = { city: "c", lines: ["l"] };
    const address2 = structuredClone(address);
    address2.lines.push("m");
    address2.city = "d";
    assert(address.lines.length == 1 && address2.lines.length == 2 && address.city == "c" && address2.zip === undefined, "an interface");

    const pair: [string, number[]] = ["a", [1]];
    const pair2 = structuredClone(pair);
    pair2[1].push(2);
    assert(pair[1].length == 1 && pair2[1].length == 2 && pair2[0] == "a", "a tuple");
}

main();
print("ALL DONE");
