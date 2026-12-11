// not own: -mm=own refuses a Map or a Set of `object` (an object goes in as Shared<T>).
// A class instance, an interface value and an array used as keys typed `object` (TypeScriptCompiler#1256):
// each conversion to `object` makes a new box, so the map and the set know a key by what the box holds,
// the instance, not by the box. A different instance with the same fields is a different key.
class C {
    constructor(public id: int) {
    }
}

interface HasId {
    id: int;
}

function main() {
    const c = new C(1);
    const d = new C(1);
    const m = new Map<object, number>();
    m.set(c, 2);
    assert(m.get(c) == 2, "get(c)");
    assert(m.has(c), "has(c)");
    assert(!m.has(d), "d is another key");
    m.set(c, 3);
    assert(m.size == 1 && m.get(c) == 3, "set(c) again replaces");

    const s = new Set<object>();
    s.add(c);
    s.add(c);
    assert(s.size == 1 && s.has(c) && !s.has(d), "set of c");

    const i: HasId = d;
    m.set(i, 4);
    assert(m.get(i) == 4 && m.size == 2, "an interface key");

    const arr = [1, 2];
    m.set(arr, 5);
    assert(m.get(arr) == 5, "an array key");

    assert(m.delete(c), "delete(c)");
    assert(!m.has(c) && m.size == 2, "c deleted");

    // enough keys for the table to grow, each found again after it has
    const keys: C[] = [];
    const many = new Map<object, int>();
    for (let k = 0; k < 200; k++) {
        const key = new C(k);
        keys.push(key);
        many.set(key, k);
    }

    let found = 0;
    for (let k = 0; k < 200; k++) {
        if (many.get(keys[k]) == k) found++;
    }

    assert(found == 200 && many.size == 200, "200 keys found");
    print("ALL DONE");
}
