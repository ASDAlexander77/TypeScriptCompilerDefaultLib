// The set methods take any set-like object - one of any class with `size`, `has` and `keys` - as JavaScript's do.
// Given as a Set, a call ran the Set's methods on it and crashed (TypeScriptCompiler#1916).
class SetLike {
    get size() {
        return 3;
    }

    has(v: any) {
        return v === 2;
    }

    *keys() {
        yield 1;
        yield 5;
    }
}

function main() {
    const s1 = new Set<number>([1, 2]);
    assert(!s1.isSubsetOf(new SetLike()));
    assert(new Set<number>([2]).isSubsetOf(new SetLike()));
    // larger than the other: no subset, whatever its has() says
    assert(!new Set<number>([2, 2.5, 3, 4]).isSubsetOf(new SetLike()));
    assert(!s1.isSupersetOf(new SetLike()));
    assert(new Set<number>([1, 5, 7, 8]).isSupersetOf(new SetLike()));
    assert(!s1.isDisjointFrom(new SetLike()));

    const u = s1.union(new SetLike());
    assert(u.size == 3 && u.has(5));
    const i = s1.intersection(new SetLike());
    assert(i.size == 1 && i.has(2));
    const d = s1.difference(new SetLike());
    assert(d.size == 1 && d.has(1));
    const x = s1.symmetricDifference(new SetLike());
    assert(x.size == 2 && x.has(1) && x.has(5));

    // and a Set, as before
    assert(s1.isSubsetOf(new Set<number>([1, 2, 3])));
    assert(s1.union(new Set<number>([3])).size == 3);

    print("ALL DONE");
}
