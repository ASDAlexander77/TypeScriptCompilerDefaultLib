// gc only: WeakMap and WeakSet are built on the collector's weak links, and this calls GC_gcollect().
// `new WeakMap()` and `new WeakSet()` with no type arguments take the defaults, as `new Map()` does
// (TypeScriptCompiler#1196): keys typed `object`. A class instance becomes a new `object` box each
// time it is given, so the map knows a key by the instance in the box, not by the box.
class Key {
    constructor(public id: int) {
    }
}

interface HasId {
    id: int;
}

// in a function of its own, so the key does not stay in the caller's frame
function addDropped(map: WeakMap<object, any>, set: WeakSet<object>, refs: WeakRef<Key>[], id: int) {
    const key = new Key(id);
    map.set(key, "dropped");
    set.add(key);
    refs.push(new WeakRef<Key>(key));
}

function basics() {
    const a = new Key(1);
    const b = new Key(2);
    const twin = new Key(1);

    const map = new WeakMap();
    assert(!map.has(a), "an empty map has nothing");
    map.set(a, 10);
    map.set(b, "two");
    assert(map.has(a) && map.has(b), "has after set");
    assert(!map.has(twin), "keys are compared by identity");
    assert(<number>map.get(a) == 10, "a number value");
    assert(<string>map.get(b) == "two", "a string value");
    map.set(a, 11);
    assert(<number>map.get(a) == 11, "set again replaces the value");
    assert(map.delete(a) && !map.has(a), "delete");
    assert(!map.delete(a), "delete of a key that is not there");

    // the same instance through an interface and as `object` is the same key
    const viaInterface: HasId = b;
    const viaObject: object = b;
    assert(map.has(viaInterface) && map.has(viaObject), "an instance is one key whatever its type");

    const arr = [1, 2, 3];
    map.set(arr, "array");
    assert(<string>map.get(arr) == "array", "an array key");

    const explicit = new WeakMap<object, int>();
    explicit.set(a, 1);
    assert(explicit.has(a) && explicit.get(a) == 1, "WeakMap<object, int>");

    const set = new WeakSet();
    assert(!set.has(a), "an empty set has nothing");
    set.add(a);
    assert(set.has(a) && !set.has(b), "has after add");
    assert(set.delete(a) && !set.has(a), "delete");
}

function collected() {
    const kept = new Key(7);
    const map = new WeakMap();
    const set = new WeakSet();
    map.set(kept, "kept");
    set.add(kept);

    const refs: WeakRef<Key>[] = [];
    for (let i = 0; i < 1000; i++) {
        addDropped(map, set, refs, i);
    }

    GC_gcollect();
    GC_gcollect();

    // not all of them: the collector scans the stack conservatively, and a stray word there can keep
    // one alive
    let cleared = 0;
    for (const ref of refs) {
        if (ref.deref() == undefined) cleared++;
    }

    assert(cleared >= 900, "the map and the set do not keep their keys alive");
    // the boxes made for `set` are gone by now: the entries stay, as they hang on the instance
    assert(<string>map.get(kept) == "kept", "a held key keeps its value");
    assert(set.has(kept), "a held key stays in the set");
}

function main() {
    basics();
    collected();
    console.log("ALL DONE");
}
