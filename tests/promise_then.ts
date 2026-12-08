// GitHub #1144 item 7a: `.then`, `.catch` and `.finally` of a promise. A promise is its value, already settled
// (USER RULING 2026-12-07): `then` gives the value to its callback at once and is what the callback returns,
// `catch` is the value (a rejection has thrown already), `finally` runs its callback and is the value.
// Was "Can't resolve property 'then' of type number".

class Thenable {
    then(x: number) {
        return x * 100;
    }
}

async function settle(): Promise<number> {
    const v = await Promise.resolve(41);
    return v + 1;
}

async function greet(name: string): Promise<string> {
    return "hi " + name;
}

async function main() {
    let seen: number = 0;
    settle().then((n) => { seen = n; });
    assert(seen == 42, "then on an async function's result, at once");

    const doubled = settle().then((n) => n * 2);
    assert(doubled == 84, "then is what its callback returns");

    const chained = Promise.resolve(5).then((n) => n + 1).then((n) => n * 10);
    assert(chained == 60, "then chained");

    const text = (await greet("a" + 1)).length;
    assert(text == 5, "await still works");
    const shout = greet("b").then((s) => s + "!");
    assert(shout == "hi b!", "then of a string");

    let rejected = false;
    const kept = settle().catch((e) => { rejected = true; });
    assert(kept == 42 && !rejected, "catch is the value");

    let ran = 0;
    const last = settle().finally(() => { ran++; });
    assert(last == 42 && ran == 1, "finally runs its callback");

    const own = new Thenable();
    assert(own.then(2) == 200, "a class's own then wins");

    console.log("ALL DONE");
}
