// split finds the text's length once, toFixed looks for a tie only where there can be one, a RegExp's pattern is
// compiled once for its calls, and a Map's keys are hashed with whole numbers: all of them give what they gave.

function splits() {
    assert("a,b,,c,".split(",").join("|") == "a|b||c|", "empty pieces");
    assert(",".split(",").length == 2, "only a separator");
    assert("".split(",").length == 1, "nothing");
    assert("abc".split("abc").join("|") == "|", "all of it");
    assert("abc".split("abcd").join("|") == "abc", "a longer separator");
    assert("a--b--c".split("--", 2).join("|") == "a|b", "limit");
    assert("aaaa".split("aa").length == 3, "separators do not overlap");
    let text = "";
    for (let i = 0; i < 500; i++) text += "w" + i + "; ";
    const parts = text.split("; ");
    assert(parts.length == 501 && parts[0] == "w0" && parts[499] == "w499" && parts[500] == "", "many");
    // a piece is a string of its own
    let first = parts[0];
    first += "!";
    assert(parts[0] == "w0" && first == "w0!", "own piece");
    assert("abcabc".indexOf("c") == 2 && "abcabc".indexOf("c", 3) == 5 && "abc".indexOf("", 9) == 3, "indexOf");
    assert("abc".indexOf("a", -4) == 0 && "abc".indexOf("a", 1) == -1, "indexOf from");
}

function fixed() {
    assert((0.5).toFixed(0) == "1" || (0.5).toFixed(0) == "0", "half");
    assert((2.5).toFixed(0) == "3", "2.5");
    assert((1.25).toFixed(1) == "1.3", "1.25");
    assert((-1.25).toFixed(1) == "-1.3", "-1.25");
    assert((1.005).toFixed(2) == "1.00", "1.005");
    assert((1.375).toFixed(2) == "1.38", "1.375");
    assert((8.345).toFixed(2) == "8.35" || (8.345).toFixed(2) == "8.34", "8.345");
    assert((0.000001).toFixed(7) == "0.0000010", "small");
    assert((10.235).toFixed(2) == "10.23", "10.235");
    assert((1234.5678).toFixed(2) == "1234.57", "1234.5678");
    assert((1e20).toFixed(2) == "100000000000000000000.00", "large");
    assert((0.037).toFixed(1) == "0.0" && (3).toFixed(2) == "3.00", "whole");
}

// more patterns than are kept, around and around, with the same source under other flags
function patterns() {
    let n: number = 0;
    for (let r = 0; r < 3; r++) {
        for (let i = 0; i < 40; i++) {
            const re = new RegExp("x" + i + "y", "g");
            if (re.test("ax" + i + "yb")) n++;
            if (re.test("ax" + (i + 100) + "yb")) n += 1000;
        }
    }

    assert(n == 120, "forty patterns");
    for (let r = 0; r < 3; r++) {
        assert("ABab".replace(/a/g, "-") == "AB-b", "case");
        assert("ABab".replace(/a/gi, "-") == "-B-b", "no case");
        assert("ABab".replace(/a/i, "-") == "-Bab", "first");
    }

    // each RegExp has a lastIndex of its own, whatever it shares
    const one = /b/g;
    const two = /b/g;
    assert(one.test("abab") && one.lastIndex == 2, "one");
    assert(two.lastIndex == 0 && two.test("abab") && two.lastIndex == 2, "two");
    assert(one.test("abab") && one.lastIndex == 4, "one again");
}

function maps() {
    const numbers = new Map<number, number>();
    for (let i: number = 0; i < 3000; i++) numbers.set(i * 0.5 - 200, i);
    let sum: number = 0;
    for (let i: number = 0; i < 3000; i++) sum += numbers.get(i * 0.5 - 200)!;
    assert(numbers.size == 3000 && sum == 4498500, "numbers");
    assert(!numbers.has(0.25) && numbers.has(-200) && numbers.has(0), "has");

    const texts = new Map<string, number>();
    for (let i: number = 0; i < 3000; i++) texts.set("key" + i, i);
    texts.set("", -1);
    texts.set("k", -2);
    sum = 0;
    for (let i: number = 0; i < 3000; i++) sum += texts.get("key" + i)!;
    assert(texts.size == 3002 && sum == 4498500 && texts.get("") == -1 && texts.get("k") == -2, "texts");
    let order = "";
    for (const [key] of texts) {
        order += key + ",";
        if (order.length > 15) break;
    }

    assert(order == "key0,key1,key2,key3,", "in the order they were set");

    const seen = new Set<string>();
    for (const word of "the cat and the dog and the bird".split(" ")) seen.add(word);
    assert(seen.size == 5, "words");
}

splits();
fixed();
patterns();
maps();
console.log("ALL DONE");
