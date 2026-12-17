// not own
// The text of an array, a Set and a Map of objects of a class without a toString (TypeScriptCompiler#1693)

class Plain {
    constructor(public n: number) {
    }
}

class Named {
    toString() {
        return "named";
    }
}

assert([new Plain(1), new Plain(2)].join(";") == "[object Object];[object Object]", "array");
assert([new Named(), new Named()].join("-") == "named-named", "toString");
const plain = new Plain(1);
const set = new Set<Plain>();
set.add(plain);
set.add(plain);
assert(set.size == 1 && set.has(plain) && !set.has(new Plain(1)), "a Set of them");
assert(`${set}` == "Set(1) { [object Object] }", "its text");
const map = new Map<Plain, Plain[]>();
map.set(plain, [plain]);
assert(map.get(plain)![0].n == 1, "a Map of them");
assert(map.toString() == "Map(1) { [object Object] => [object Object] }", "its text");
print("ALL DONE");
