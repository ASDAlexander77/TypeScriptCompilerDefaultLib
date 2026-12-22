// not own: there a generator read through an Iterable is not closed by the loop, but by being released
// A generator given as an Iterable is closed when the loop is left early (TypeScriptCompiler#2355)
let log = "";

function* numbers(): Generator<number> {
    try {
        yield 1;
        yield 2;
    } finally {
        log += "closed;";
    }
}

function first(it: Iterable<number>): number {
    for (const x of it) return x;
    return -1;
}

function total(it: Iterable<number>): number {
    let sum = 0;
    for (const x of it) sum += x;
    return sum;
}

function same(got: string, wanted: string) {
    if (got != wanted) print("got: " + got + " wanted: " + wanted);
    assert(got == wanted, "a text differs");
}

function main() {
    assert(first(numbers()) == 1, "the first");
    same(log, "closed;");
    assert(total(numbers()) == 3, "all of them");
    same(log, "closed;closed;");
    assert(total([4, 5]) == 9, "an array");
    same(encodeURIComponent("a b&c"), "a%20b%26c");
    same(decodeURIComponent("a%20b%26c"), "a b&c");
    print("ALL DONE");
}
