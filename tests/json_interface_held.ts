// not own
// JSON.stringify of an interface value writes the object it holds by that object's own type (TypeScriptCompiler#2593):
// every field of the object, in the object's order, as JavaScript does - not the interface's alone
interface Rec {
    id: number;
    name: string;
    tags: string[];
    score?: number;
}

interface Named {
    name: string;
}

interface Sized extends Named {
    size: number;
}

interface Tree {
    label: string;
    children: Tree[];
}

interface Holder {
    inner: Named;
    list: Named[];
    maybe: Named | null;
}

// (the constructor first: its parameter property is the first key, as in JavaScript - and with a compiler from before
// TypeScriptCompiler#2599, which listed the keys in the order of the declarations)
class User implements Named {
    constructor(public name: string) {
    }

    private secret = 7;
    tags = ["a", "b"];
}

class Stamp implements Named {
    constructor(public name: string) {
    }

    toJSON() {
        return "stamp:" + this.name;
    }
}

function same(text: string, expected: string) {
    if (text != expected) print(text, expected);
    assert(text == expected);
}

function main() {
    // the interface's own fields; an optional one left out is not written
    const r: Rec = { id: 1, name: "a", tags: ["x", "y"] };
    same(JSON.stringify(r), '{"id":1,"name":"a","tags":["x","y"]}');
    const scored: Rec = { id: 2, name: "b", tags: [], score: 0.5 };
    same(JSON.stringify(scored), '{"id":2,"name":"b","tags":[],"score":0.5}');

    // an object with more fields, in another order: the object's own
    const wide = { name: "w", id: 3, tags: ["t"], extra: true };
    const narrowed: Rec = wide;
    same(JSON.stringify(narrowed), '{"name":"w","id":3,"tags":["t"],"extra":true}');

    // an array of them, each by its own object
    const recs: Rec[] = [r, narrowed, scored];
    same(JSON.stringify(recs),
        '[{"id":1,"name":"a","tags":["x","y"]},{"name":"w","id":3,"tags":["t"],"extra":true},{"id":2,"name":"b","tags":[],"score":0.5}]');
    const built: Rec[] = [];
    for (let i = 0; i < 3; i++) {
        built.push({ id: i, name: "n" + i, tags: ["t" + i], score: i * 1.5 });
    }

    same(JSON.stringify(built),
        '[{"id":0,"name":"n0","tags":["t0"],"score":0},{"id":1,"name":"n1","tags":["t1"],"score":1.5},{"id":2,"name":"n2","tags":["t2"],"score":3}]');

    // a class object held: written as the class's object is when given itself - its private fields too, as JavaScript
    // writes them - or what its toJSON() gives
    const user: Named = new User("u");
    same(JSON.stringify(user), '{"name":"u","secret":7,"tags":["a","b"]}');
    const stamp: Named = new Stamp("s");
    same(JSON.stringify(stamp), '"stamp:s"');
    const mixed: Named[] = [user, stamp, { name: "plain" }, { name: "more", ...{ size: 2 } }];
    same(JSON.stringify(mixed), '[{"name":"u","secret":7,"tags":["a","b"]},"stamp:s",{"name":"plain"},{"name":"more","size":2}]');

    // an interface that extends another, and one seen as its base
    const sized: Sized = { name: "s", size: 4 };
    same(JSON.stringify(sized), '{"name":"s","size":4}');
    const asNamed: Named = sized;
    same(JSON.stringify(asNamed), '{"name":"s","size":4}');

    // interface values inside interface values
    const holder: Holder = { inner: sized, list: [user, { name: "l" }], maybe: null };
    same(JSON.stringify(holder), '{"inner":{"name":"s","size":4},"list":[{"name":"u","secret":7,"tags":["a","b"]},{"name":"l"}],"maybe":null}');
    holder.maybe = stamp;
    same(JSON.stringify(holder), '{"inner":{"name":"s","size":4},"list":[{"name":"u","secret":7,"tags":["a","b"]},{"name":"l"}],"maybe":"stamp:s"}');

    // a tree of them, with spacing
    const tree: Tree = { label: "root", children: [{ label: "a", children: [] }, { label: "b", children: [{ label: "c", children: [] }] }] };
    same(JSON.stringify(tree), '{"label":"root","children":[{"label":"a","children":[]},{"label":"b","children":[{"label":"c","children":[]}]}]}');
    same(JSON.stringify({ label: "x", children: [] } as Tree, null, 2), '{\n  "label": "x",\n  "children": []\n}');

    // one that holds itself: a TypeError, as in JavaScript
    const loop: Tree = { label: "loop", children: [] };
    loop.children.push(loop);
    let refused = false;
    try {
        JSON.stringify(loop);
    } catch (e) {
        refused = e instanceof TypeError;
    }

    assert(refused, "a circular structure");
    // ...and the next call is not disturbed by it
    same(JSON.stringify(tree.children[0]), '{"label":"a","children":[]}');

    // the same object twice, not inside itself, is written twice
    const twice: Named[] = [sized, sized];
    same(JSON.stringify(twice), '[{"name":"s","size":4},{"name":"s","size":4}]');

    // an object JSON.parse made, given as the interface
    const parsed: Rec = JSON.parse('{"id":9,"name":"p","tags":["q"]}');
    same(JSON.stringify(parsed), '{"id":9,"name":"p","tags":["q"]}');

    // through a replacer and as a field of an object literal
    same(JSON.stringify({ first: r, n: 1 }), '{"first":{"id":1,"name":"a","tags":["x","y"]},"n":1}');
    same(JSON.stringify(recs, ["id"]), '[{"id":1},{"id":3},{"id":2}]');

    print("ALL DONE");
}

main();
