// not own: an object there has one owner, and this test shares them
// JSON.stringify of a circular structure throws a TypeError, one of shared objects does not (TypeScriptCompiler#1895)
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

    print("ALL DONE");
}
