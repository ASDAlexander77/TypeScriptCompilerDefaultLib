// Hunt 20 in the library (TypeScriptCompiler#2265, #2270, #2276)

function same(actual: string, expected: string) {
    if (actual != expected) {
        print("FAILED:", actual, "expected", expected);
        assert(false);
    }
}

function wholeCharacters() {
    same("é".match(/./)![0], "é");
    same("aéb".match(/[^a-z]/g)!.join("|"), "é");
    same(/^.$/.test("é") ? "yes" : "no", "yes");
    same("añb".replace(/./g, "x"), "xxx");
    same("日本".split(/(?:)/).join("|"), "日|本");
    same("é😀".match(/./gu)!.join("|"), "é|😀");
    same("abc".match(/./g)!.join("|"), "a|b|c");
    same("a-é_ñ".replace(/\W/g, "."), "a.._.");
}

function countOf<T extends PropertyKey>(keys: T[]) {
    return keys.length;
}

function lengthOf(xs: ArrayLike<number>) {
    return xs.length;
}

function undefinedValues() {
    const record: Record<string, number | undefined> = {};
    record["a"] = 1;
    record["b"] = undefined;
    record["7"] = undefined;
    record["3"] = 5;
    same(Object.keys(record).join(), "3,7,a,b");
    record["a"] = undefined;
    same("" + Object.keys(record).length, "4");

    // a value type with no undefined in it: writing one deletes the entry, as before
    const numbers: Record<string, number> = { x: 1, y: 2 };
    delete numbers["x"];
    same(Object.keys(numbers).join(), "y");
    numbers["10"] = 3;
    numbers["9"] = 4;
    same(JSON.stringify(numbers), '{"9":4,"10":3,"y":2}');
}

function main() {
    wholeCharacters();
    same("" + countOf(["a", "b"]), "2");
    same("" + lengthOf([1, 2, 3]), "3");
    undefinedValues();
    print("ALL DONE");
}
