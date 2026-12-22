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


function main() {
    assert(first(numbers()) == 1, "the first");
    assert(log == "closed;", "closed by the loop");
    assert(total(numbers()) == 3, "all of them");
    assert(log == "closed;closed;", "closed by the loop");
    assert(total([4, 5]) == 9, "an array");
    print("ALL DONE");
}
