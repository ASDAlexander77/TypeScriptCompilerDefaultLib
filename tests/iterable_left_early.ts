// not own: a Set can't be given as an Iterable there
// A loop over an Iterable or an IterableIterator left early closes the generator it was given, as an Iterator's does
// (TypeScriptCompiler#2106)
let log = "";

function* src(): Generator<number> {
    try {
        yield 1;
        yield 2;
    } finally {
        log += "closed;";
    }
}

function first(it: Iterable<number>) {
    for (const x of it) return x;
    return 0;
}

function firstOf(it: IterableIterator<number>) {
    for (const x of it) return x;
    return 0;
}

function main() {
    assert(first(src()) == 1 && log == "closed;", "an Iterable");
    log = "";
    assert(firstOf(src()) == 1 && log == "closed;", "an IterableIterator");
    assert(first([5, 6]) == 5 && first(new Set<number>([7])) == 7, "an array and a Set");
    print("ALL DONE");
}

main();
