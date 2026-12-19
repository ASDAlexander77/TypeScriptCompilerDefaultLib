// Unicode property escapes under the u flag, \p{...} and \P{...}, and a SyntaxError for a pattern that can't be one
// (TypeScriptCompiler#1899): the engine printed "invalid range between braces" at the first match, which then failed,
// and `(?M-:a)` was taken.
function throws(source: string, flags: string) {
    try {
        new RegExp(source, flags);
        return false;
    } catch (e) {
        return true;
    }
}

function main() {
    assert(/\p{Hex_Digit}/u.test("0") && !/\p{ASCII_Hex_Digit}/u.test("g"), "binary properties");
    assert(/\p{Script=Greek}/u.test("α") && !/\p{Script=Greek}/u.test("a") && /\p{sc=Cyrl}/u.test("Ж"), "scripts");
    assert("Größe Ωmega 123".match(/\p{L}+/gu)!.join("|") == "Größe|Ωmega", "a general category");
    assert("a1b2".replace(/\P{L}/gu, "_") == "a_b_", "\\P");
    assert(/^[\p{Lu}\d]+$/u.test("ÀB9") && !/^[\p{Lu}\d]+$/u.test("àb"), "in a class with other members");
    assert("日本語abc".replace(/\p{Script=Han}/gu, "#") == "###abc", "Han");
    assert(/^\p{N}+$/u.test("١٢٣"), "non-ASCII digits");
    assert(/\p{L}/.test("p{L}"), "without u it is p{L}");

    assert(throws("(?M-:a)", "i"), "an invalid modifier");
    assert(throws("\\p{NoSuch}", "u"), "an unknown property");
    assert(throws("(a", ""), "an unterminated group");
    assert(!throws("a(?:b)c", ""), "a valid one");
    print("ALL DONE");
}
