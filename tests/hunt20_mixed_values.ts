// not own: a union of a Map and other values given to JSON.stringify, and a Map whose values are functions
// (TypeScriptCompiler#2266, #2283)

function same(actual: string, expected: string) {
    if (actual != expected) {
        print("FAILED:", actual, "expected", expected);
        assert(false);
    }
}

type Fn = (n: number) => number;

function main() {
    same(JSON.stringify([new Map<string, number>([["a", 1]]), 5, "x"]), '[{},5,"x"]');
    same(JSON.stringify([new Set<number>([1]), { a: 1 }]), '[{},{"a":1}]');

    const functions = new Map<string, Fn | [Fn, string]>();
    functions.set("sq", (n: number) => n * n);
    functions.set("neg", [(n: number) => -n, "g"]);
    same(functions.size.toString(), "2");
    print("ALL DONE");
}
