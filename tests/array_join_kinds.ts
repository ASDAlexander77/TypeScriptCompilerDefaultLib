// join appends each element's text to one result (TypeScriptCompilerDefaultLib#206): strings, numbers, booleans,
// missing elements, objects, typed arrays; separators of no, one and several characters
class Named {
    constructor(private name: string) {
    }

    toString() {
        return "<" + this.name + ">";
    }
}

function main() {
    assert(["a", "b", "c"].join() == "a,b,c" && ["a", "b", "c"].join("") == "abc" && ["a", "b", "c"].join(" - ") == "a - b - c", "strings");
    assert(["", "", ""].join() == ",," && ["", "x"].join("-") == "-x" && ["x", ""].join("-") == "x-", "empty strings keep their separators");
    const none: string[] = [];
    assert(none.join() == "" && none.join("abc") == "" && ["one"].join("abc") == "one", "no element, one element");
    assert([1, 2, 3].join() == "1,2,3" && [1.5, -2, 1e21, 0.1].join(";") == "1.5;-2;1e+21;0.1", "numbers");
    assert([true, false].join() == "true,false", "booleans");
    const maybe: (string | undefined)[] = ["a", undefined, "c"];
    assert(maybe.join() == "a,,c", "undefined is empty");
    const orNull: (string | null)[] = [null, "b", null];
    assert(orNull.join("+") == "+b+", "null is empty");
    assert([new Named("x"), new Named("y")].join(" ") == "<x> <y>", "objects by their toString");
    assert([[1, 2], [3]].join(";") == "1,2;3", "arrays of arrays");
    assert([1, 2, 3].toString() == "1,2,3", "toString is join");

    // long: the result grows many times
    const parts: string[] = [];
    for (let i = 0; i < 5000; i++) parts.push("w" + i);
    const joined = parts.join(",");
    let length = 4999;
    for (let i = 0; i < 5000; i++) length += parts[i].length;
    assert(joined.length == length, "the length of a long join");
    assert(joined.startsWith("w0,w1,w2,") && joined.endsWith(",w4998,w4999"), "its ends");
    assert(joined.split(",").length == 5000, "and back");
    assert(parts[0] == "w0" && parts[4999] == "w4999", "the elements are as they were");
    const numbers: number[] = [];
    for (let i = 0; i < 3000; i++) numbers.push(i);
    const text = numbers.join("");
    assert(text.length == 10 + 90 * 2 + 900 * 3 + 2000 * 4 && text.startsWith("0123456789101112"), "numbers without a separator");
    // the separator is a text of its own, and so is the result
    const sep = "ab";
    const first = ["1", "2"].join(sep);
    const second = ["3", "4"].join(sep);
    assert(first == "1ab2" && second == "3ab4" && sep == "ab", "two joins, two results");

    assert(new Uint8Array([1, 2, 250]).join() == "1,2,250" && new Uint8Array([1, 2, 250]).join("") == "12250", "Uint8Array");
    assert(new Float64Array([0.5, -1]).join(" ") == "0.5 -1" && new Int16Array(0).join() == "", "Float64Array, an empty one");
    assert(new Float32Array([0.5, 2]).join("|") == "0.5|2", "Float32Array");

    console.log("ALL DONE");
}
main();
