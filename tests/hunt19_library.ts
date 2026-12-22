// Hunts 18 and 19 in the library (TypeScriptCompiler#2231, #2244, #2249)

function same(actual: string, expected: string) {
    if (actual != expected) {
        print("FAILED:", actual, "expected", expected);
        assert(false, "hunt19_library");
    }
}

// #2231: a Map and a Set are {} in JSON
function jsonOfCollections() {
    same(JSON.stringify([new Map<string, number>(), new Set([1])]), "[{},{}]");
    same(JSON.stringify({ m: new Map([["a", 1]]) }), "{\"m\":{}}");
}

// #2244: the array given to the callback of reduce and reduceRight
function reduceWithArray() {
    same(`${[1, 2, 3].reduce((a, x, i, all) => a + x * all[(i + 1) % all.length], 0)}`, "11");
    same(`${[1, 2].reduceRight((a, x, i, all) => a + all.length, 0)}`, "4");
    same(`${[1, 2, 3].reduce((a, x) => a + x)}`, "6");
}

// #2249: escapes of code points, and classes with a character past ASCII in them
function codePointsInPatterns() {
    same("e\u0301x".replace(/[\u0300-\u036f]/g, ""), "ex");
    assert(/\u00e9/.test("é"), "\\u of a letter");
    assert(/\x41/.test("A") && /[\x41-\x43]/.test("B"), "\\x");
    assert(/[\u{1F600}]/u.test("😀") && /\u{41}/u.test("A"), "\\u{}");
    assert(!/[é]/.test("è") && /[é]/.test("é"), "a class of one letter");
    same("héè".replace(/[éè]/g, "e"), "hee");
    same("añbñc".split(/[ñ]/).join("|"), "a|b|c");
    same("a1é".replace(/[^\u0000-\u007f]/g, ""), "a1");
    same("éé!".replace(/é+/, "e"), "e!");
    assert(/[^\p{L}]/u.test("1") && !/[^\p{L}]/u.test("é"), "a property in a negated class");
}

function main() {
    jsonOfCollections();
    reduceWithArray();
    codePointsInPatterns();
    print("ALL DONE");
}
