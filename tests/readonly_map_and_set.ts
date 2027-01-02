// ReadonlyMap and ReadonlySet: a Map and a Set given to what only reads them (#287)
function sum(m: ReadonlyMap<string, number>): number {
    let total = 0;
    for (const [, v] of m) total += v;
    return total;
}

function longest(s: ReadonlySet<string>): string {
    let found = "";
    s.forEach((x) => { if (x.length > found.length) found = x; });
    return found;
}

class Registry {
    private names = new Map<string, number>();

    put(name: string, n: number): void { this.names.set(name, n); }

    get all(): ReadonlyMap<string, number> { return this.names; }
}

interface Graph { edges: ReadonlyMap<string, ReadonlySet<string>>; }

function main() {
    const m = new Map<string, number>([["a", 1], ["b", 2.5]]);
    assert(sum(m) == 3.5, "a map given");
    assert(sum(new Map<string, number>()) == 0, "an empty one");
    assert(longest(new Set<string>(["a", "abc", "ab"])) == "abc", "a set given");

    const r = new Registry();
    r.put("x", 1);
    const all = r.all;
    r.put("y", 2);
    assert(all.size == 2 && all.get("y") == 2 && all.has("x") && !all.has("z"), "the same map");

    const held: ReadonlySet<number> = new Set<number>([1, 2, 2]);
    assert(held.size == 2 && [...held].join() == "1,2", "a set held");

    print("ALL DONE");
}

main();
