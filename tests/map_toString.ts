// not own
// the text of a Map (TypeScriptCompiler#1685)
class Plain {
    constructor(public n: number) {
    }
}

function main() {
    const m = new Map<string, number>([["a", 1], ["b", 2.5]]);
    assert(m.toString() == "Map(2) { a => 1, b => 2.5 }" && `${m}` == m.toString());
    m.delete("a");
    assert(m.toString() == "Map(1) { b => 2.5 }");
    console.log(m, new Set<string>(["x"]));
    const handlers = new Map<string, () => number>();
    handlers.set("f", () => 1);
    assert(handlers.get("f")!() == 1);
    print("ALL DONE");
}

main();
