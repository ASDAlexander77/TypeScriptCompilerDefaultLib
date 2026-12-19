// not own: an object there has one owner, and this test shares them
// JSON.stringify of a circular structure throws a TypeError, one of shared objects does not (TypeScriptCompiler#1895);
// Map and Set keys typed any are told apart by SameValueZero (#1896)
class Node1895 { v = 1; next: Node1895 | null = null; }
class Point1895 { constructor(public x: number, public y: number) {} }
class Pair1895 { a = new Point1895(1, 2); b = this.a; }

function circular(f: () => string): boolean {
    try {
        f();
        return false;
    } catch (e) {
        return (e as Error).name == "TypeError";
    }
}

function main() {
    const list: any[] = [];
    list.push(list);
    assert(circular(() => JSON.stringify(list)));

    const n = new Node1895();
    n.next = n;
    assert(circular(() => JSON.stringify(n)));

    const shared: any = { v: 2 };
    const both: any = { a: shared, b: [shared, [shared]] };
    assert(JSON.stringify(both) == '{"a":{"v":2},"b":[{"v":2},[{"v":2}]]}');
    assert(JSON.stringify(new Pair1895()) == '{"a":{"x":1,"y":2},"b":{"x":1,"y":2}}');
    assert(JSON.stringify([1, [2]]) == "[1,[2]]");

    // #1896
    const keys: any[] = [0, undefined, false, NaN, null, ""];
    for (let i = 0; i < keys.length; i++) {
        for (let j = i + 1; j < keys.length; j++) {
            const m = new Map<any, number>();
            m.set(keys[i], 1);
            m.set(keys[j], 2);
            assert(m.size == 2);
        }
    }

    assert(new Set<any>([0, false, null, "", undefined]).size == 5);
    const t = new Set<any>([NaN, NaN, 0, -0, "a", "a", 1, "1"]);
    assert(t.size == 5 && t.has(NaN) && t.has(-0) && t.has("1") && !t.has(2));

    print("ALL DONE");
}
