// gc only: this calls GC_gcollect() itself, which the compiler rejects under any other model.
// Under gc a WeakRef is a link the collector clears; its own-model test is in the compiler's suite.
class Foo {
    constructor(public value: int) {
    }
}

// many: the collector scans the stack and the registers conservatively, and may take what is left in one of them for a pointer
// to an object. That keeps one or two alive, a WeakRef that holds its target all of them
function makeAndDrop(): WeakRef<Foo>[] {
    const refs: WeakRef<Foo>[] = [];
    for (let i = 0; i < 200; i++) {
        const obj = new Foo(42);
        refs.push(new WeakRef<Foo>(obj));
    }

    return refs;
}

function countAlive(refs: WeakRef<Foo>[]): int {
    let alive = 0;
    for (const ref of refs) {
        if (ref.deref() != undefined) alive++;
    }

    return alive;
}

// in a function of its own, so no pointer to the object stays in main's frame for the
// collector's conservative stack scan to find
function aliveValue(ref: WeakRef<Foo>): int {
    const target = ref.deref();
    return target != undefined ? target.value : -1;
}

// writes plain numbers over the stack below main's frame. A function main called before - aliveValue,
// deref - can leave the object's address in a slot there (unoptimized code keeps every value in memory),
// and the collection runs over that same stretch of stack and keeps whatever it finds there alive.
function clearStack(depth: int): int {
    const a = depth;
    const b = depth + 1;
    const c = depth + 2;
    const d = depth + 3;
    return depth > 0 ? clearStack(depth - 1) + a + b + c + d : 0;
}

function main() {
    const refs = makeAndDrop();

    // nothing has collected yet
    assert(aliveValue(refs[0]) == 42, "deref before a collection gives the object");
    assert(countAlive(refs) > 0);

    // one that is still held
    const kept = new Foo(7);
    const keptRef = new WeakRef<Foo>(kept);

    clearStack(200);
    GC_gcollect();
    GC_gcollect();

    assert(countAlive(refs) < 10, "deref after the last reference went and a collection ran");
    assert(aliveValue(keptRef) == 7, "a held object survives the collection");
    assert(kept.value == 7);

    console.log("ALL DONE");
}
