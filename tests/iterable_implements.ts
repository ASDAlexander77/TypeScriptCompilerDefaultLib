// not own
// a class that implements Iterable<T> by its [Symbol.iterator] (TypeScriptCompiler#1682), an iterator written by hand (#1681),
// the keys of a dictionary's element (#1680), Number of null and undefined (#1684)
class Halves implements Iterable<number> {
    *[Symbol.iterator](): Iterator<number> {
        yield 1;
        yield 2.5;
    }
}

class Names implements Iterable<string> {
    constructor(private n: number) {
    }

    [Symbol.iterator](): Iterator<string> {
        let i = 0;
        return { next: () => i < this.n ? { value: "s" + i++, done: false } : { value: undefined, done: true } };
    }
}

class Counter {
    [Symbol.iterator](): Iterator<number> {
        let c = 0;
        return { next: () => c < 3 ? { value: c++, done: false } : { value: undefined, done: true } };
    }
}

type Graph = { [name: string]: { [to: string]: number } };

function main() {
    assert([...new Halves()].join() == "1,2.5" && [...new Names(2)].join() == "s0,s1" && [...new Counter()].join() == "0,1,2");

    const graph: Graph = { a: { b: 1, c: 2 }, b: {} };
    let text = "";
    for (const from of Object.keys(graph)) {
        text += from + Object.keys(graph[from]).join("") + Object.values(graph[from]).join("");
        for (const [to, w] of Object.entries(graph[from])) text += to + w;
    }

    assert(text == "abc12b1c2b");
    const missing = Number(undefined);
    assert(Number(null) == 0 && missing != missing);
    print("ALL DONE");
}

main();
