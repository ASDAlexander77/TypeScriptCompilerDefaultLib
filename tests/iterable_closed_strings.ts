// A generator of strings or objects left early is closed under every memory model: -mm=own gives return() no value
// (TypeScriptCompiler#2106)
let log = "";

class Item {
    constructor(public name: string) {}
}

function* words(): Generator<string> {
    try {
        yield "a" + log.length;
        yield "b" + log.length;
    } finally {
        log += "words;";
    }
}

function* items(): Generator<Item> {
    try {
        yield new Item("x" + log.length);
        yield new Item("y" + log.length);
    } finally {
        log += "items;";
    }
}

function first(it: Iterable<string>) {
    for (const w of it) return w.length;
    return 0;
}

function main() {
    for (const w of words()) {
        assert(w == "a0", "the first word");
        break;
    }
    assert(log == "words;", "words left early");

    for (const i of items()) {
        assert(i.name == "x6", "the first item");
        break;
    }
    assert(log == "words;items;", "items left early");

    assert(first(words()) == 3, "through an Iterable");
    assert(log == "words;items;words;", "closed through an Iterable");
    print("ALL DONE");
}

main();
