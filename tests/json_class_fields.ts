// not own
// JSON.stringify of a class's object, an interface value and a dictionary (TypeScriptCompiler#1694)

class Point {
    constructor(public x: number, public y: number) {
    }
}

class Shape {
    name = "s";
    corners = [new Point(1, 2)];
    note: string | null = null;
    size?: number;
    done = false;
    onClick?: () => void;
}

class Circle extends Shape {
    radius = 3;

    constructor() {
        super();
        this.name = "c";
    }
}

class Secret {
    constructor(private word: string) {
    }

    toJSON() {
        return { length: this.word.length };
    }
}

interface Named {
    name: string;
    size?: number;
}

type Change = { x?: number, y: number };

assert(JSON.stringify(new Point(1, 2.5)) == '{"x":1,"y":2.5}', "class");
assert(JSON.stringify(new Shape()) == '{"name":"s","corners":[{"x":1,"y":2}],"note":null,"done":false}', "nested");
assert(JSON.stringify(new Circle()).indexOf('"radius":3') > 0, "the base's fields and its own");
assert(JSON.stringify([new Secret("abc")]) == '[{"length":3}]', "toJSON");

const named: Named = { name: "n" };
assert(JSON.stringify(named) == '{"name":"n"}', "interface");
assert(JSON.stringify([named, { name: "m", size: 2 }]) == '[{"name":"n"},{"name":"m","size":2}]', "interfaces");
const shape: Named = new Shape();
assert(JSON.stringify(shape).indexOf('"corners"') > 0, "the object it holds");

const change: Change = { y: 1 };
assert(JSON.stringify(change) == '{"y":1}', "an optional field left out");
assert(JSON.stringify({ x: 0, y: 1 } as Change) == '{"x":0,"y":1}', "an optional field given");

const counts: Record<string, number> = { a: 1, "b c": 2 };
assert(JSON.stringify(counts) == '{"a":1,"b c":2}', "dictionary");
assert(JSON.stringify({ counts, all: [counts] }) == '{"counts":{"a":1,"b c":2},"all":[{"a":1,"b c":2}]}', "dictionaries in it");
print("ALL DONE");
