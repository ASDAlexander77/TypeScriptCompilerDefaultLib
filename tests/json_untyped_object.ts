// not own
// A value typed `object` is written by JSON.stringify as what it holds, wherever it is: a field of it did not compile
// ("toJSON" of an object of no shape). TypeScriptCompiler#2641
function check(what: string, got: string, expected: string) {
    if (got != expected) {
        throw new Error(what + ": got " + got + ", expected " + expected);
    }
}

class Point {
    public x = 1;
    public y = 2;
}

class Dated {
    public at = 1;
    toJSON(): string {
        return "a date";
    }
}

class Holder {
    public held: object;
    public count = 3;
    constructor(held: object) {
        this.held = held;
    }
}

function main() {
    const o: object = new Point();
    check("itself", JSON.stringify(o), '{"x":1,"y":2}');
    check("a literal", JSON.stringify(<object>{ a: 1, b: "x" }), '{"a":1,"b":"x"}');
    check("a field", JSON.stringify({ held: o, n: 1 }), '{"held":{"x":1,"y":2},"n":1}');
    check("a class's field", JSON.stringify(new Holder(new Point())), '{"held":{"x":1,"y":2},"count":3}');
    const list: object[] = [new Point(), { a: 1 }];
    check("elements", JSON.stringify(list), '[{"x":1,"y":2},{"a":1}]');
    check("its toJSON", JSON.stringify({ d: new Dated() }), '{"d":"a date"}');
    print("ALL DONE");
}

main();
