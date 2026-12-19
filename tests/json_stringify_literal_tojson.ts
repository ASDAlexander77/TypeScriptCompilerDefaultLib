// JSON.stringify of an object literal with a toJSON() of its own writes what it gives, as for a class
// (TypeScriptCompiler#1956); the method was left out and the object written as {}.
function main() {
    const point = {
        x: 1,
        y: 2,
        toJSON() {
            return { x: this.x };
        },
    };
    assert(JSON.stringify({ toJSON() { return { x: 1 }; } }) == '{"x":1}');
    assert(JSON.stringify(point) == '{"x":1}');
    assert(JSON.stringify({ p: point }) == '{"p":{"x":1}}');
    assert(JSON.stringify({ a: 1, b: [2] }) == '{"a":1,"b":[2]}');
    print("ALL DONE");
}
