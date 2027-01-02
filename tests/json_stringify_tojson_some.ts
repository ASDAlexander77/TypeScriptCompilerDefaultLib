// not own
// JSON.stringify where only some of the objects an array holds have a toJSON() (TypeScriptCompiler#3084), and where a
// toJSON() says it gives an `object`: its fields were not found, and {} was written
function check(what: string, got: string, expected: string) {
    if (got != expected) {
        throw new Error(what + ": got " + got + ", expected " + expected);
    }
}

class Circle {
    public r = 1;
}

class Named {
    public s = "x";
    toJSON() {
        return { me: this.s };
    }
}

class Short {
    toJSON() {
        return "d";
    }
}

class Loose {
    toJSON(): object {
        return { a: 1, c: new Circle() };
    }
}

class Listed {
    toJSON(): object {
        return [1, { b: 2 }, new Date(0)];
    }
}

function either(v: Circle | Short | null) {
    return JSON.stringify(v);
}

function dated(v?: Circle | Date) {
    return JSON.stringify({ v });
}

function main() {
    const xs = [new Named(), new Circle()];
    check("some", JSON.stringify(xs), '[{"me":"x"},{"r":1}]');
    check("indented", JSON.stringify(xs, null, 1), '[\n {\n  "me": "x"\n },\n {\n  "r": 1\n }\n]');
    check("a date", JSON.stringify([new Date(0), new Circle()]), '["1970-01-01T00:00:00.000Z",{"r":1}]');
    check("null", either(null), "null");
    check("no toJSON", either(new Circle()), '{"r":1}');
    check("toJSON", either(new Short()), '"d"');
    check("undefined field", dated(), "{}");
    check("field", dated(new Circle()) + dated(new Date(5)), '{"v":{"r":1}}{"v":"1970-01-01T00:00:00.005Z"}');
    check("object", JSON.stringify(new Loose()), '{"a":1,"c":{"r":1}}');
    check("object in an array", JSON.stringify([new Loose()]), '[{"a":1,"c":{"r":1}}]');
    check("array as object", JSON.stringify(new Listed()), '[1,{"b":2},"1970-01-01T00:00:00.000Z"]');
    const some: (Circle | string)[] = ["t", new Circle()];
    check("beside a text", JSON.stringify(some), '["t",{"r":1}]');
    const nums: (Circle | number | null)[] = [1, null, new Circle()];
    check("beside a number", JSON.stringify(nums), '[1,null,{"r":1}]');
    print("ALL DONE");
}

main();
