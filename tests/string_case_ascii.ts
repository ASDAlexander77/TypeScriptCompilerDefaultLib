// toUpperCase and toLowerCase of an ASCII text change the case of its letters alone, in one pass over it, and
// String.fromCharCode of ASCII codes writes them into the text (TypeScriptCompilerDefaultLib#203)
function main() {
    // every ASCII character but 0, which ends a text
    let all = "";
    for (let code = 1; code < 128; code++) all += String.fromCharCode(code);
    assert(all.length == 127, "127 characters");
    const upper = all.toUpperCase();
    const lower = all.toLowerCase();
    assert(upper.length == 127 && lower.length == 127, "of the same length");
    for (let i = 0; i < 127; i++) {
        const code = i + 1;
        const isLower = code >= 97 && code <= 122;
        const isUpper = code >= 65 && code <= 90;
        assert(upper.charCodeAt(i) == (isLower ? code - 32 : code), "upper case of a character");
        assert(lower.charCodeAt(i) == (isUpper ? code + 32 : code), "lower case of a character");
    }

    assert(all.charCodeAt(0) == 1 && all.charCodeAt(126) == 127, "the text itself is as it was");
    assert("".toUpperCase() == "" && "".toLowerCase() == "", "the empty text");
    assert("Hello, World 123!".toUpperCase() == "HELLO, WORLD 123!", "a sentence, upper");
    assert("Hello, World 123!".toLowerCase() == "hello, world 123!", "a sentence, lower");
    assert("@[`{".toUpperCase() == "@[`{" && "@[`{".toLowerCase() == "@[`{", "the characters next to the letters");

    // a long text: the loop over it is done in pieces of many bytes, with a rest
    for (let n = 1; n < 70; n++) {
        let text = "";
        for (let i = 0; i < n; i++) text += String.fromCharCode(97 + i % 26);
        const up = text.toUpperCase();
        assert(up.length == n, "the length is kept");
        for (let i = 0; i < n; i++) assert(up.charCodeAt(i) == 65 + i % 26, "each letter upper");
        assert(up.toLowerCase() == text, "and back");
    }

    // past ASCII: by code points, wherever in the text the character is
    assert("äöü".toUpperCase() == "ÄÖÜ", "past ASCII, upper");
    assert("ÄÖÜ".toLowerCase() == "äöü", "past ASCII, lower");
    assert("abcdefghijklmnopqrstuvwxyzé".toUpperCase() == "ABCDEFGHIJKLMNOPQRSTUVWXYZÉ", "é at the end of a long text");
    assert("Éabcdefghijklmnopqrstuvwxyz".toLowerCase() == "éabcdefghijklmnopqrstuvwxyz", "É at the start");
    assert("straße".toUpperCase() == "STRASSE", "ß is SS");

    // the text is not changed
    const word = "MiXed";
    const wordUpper = word.toUpperCase();
    const wordLower = word.toLowerCase();
    assert(word == "MiXed" && wordUpper == "MIXED" && wordLower == "mixed", "the text itself stays");

    // fromCharCode
    assert(String.fromCharCode(97) == "a" && String.fromCharCode(97).length == 1, "one ASCII code");
    assert(String.fromCharCode(72, 105) == "Hi", "two ASCII codes");
    assert(String.fromCharCode() == "" && String.fromCharCode().length == 0, "no codes");
    assert(String.fromCharCode(0) == "" && String.fromCharCode(0).length == 0, "a 0 ends the text");
    assert(String.fromCharCode(97, 0, 98) == "a" && String.fromCharCode(97, 0, 98).length == 1, "a 0 in the middle ends it");
    assert(String.fromCharCode(127) .length == 1 && String.fromCharCode(127).charCodeAt(0) == 127, "the last ASCII code");
    assert(String.fromCharCode(128).length == 2, "the first code past ASCII is two bytes");
    assert(String.fromCharCode(97, 0xE9, 98) == "aéb", "ASCII and past ASCII together");
    assert(String.fromCharCode(0x10061) == "a", "only the low 16 bits count");
    assert(String.fromCharCode(0xD83D, 0xDE00) == "😀", "a surrogate pair");
    assert(String.fromCharCode(97, 0xD83D, 0xDE00, 98).length == 6, "a pair between ASCII codes");
    const codes: int[] = [];
    for (let i = 0; i < 300; i++) codes.push(48 + i % 10);
    const digits = String.fromCharCode(...codes);
    assert(digits.length == 300 && digits.startsWith("0123456789012") && digits.endsWith("789"), "300 codes");
    let built = "";
    for (let i = 0; i < 1000; i++) built += String.fromCharCode(97 + i % 26);
    assert(built.length == 1000 && built.startsWith("abcdefghijklmnopqrstuvwxyzab"), "appended one at a time");
    // (each result is a text of its own)
    const x = String.fromCharCode(120);
    const y = String.fromCharCode(121);
    assert(x == "x" && y == "y", "two results, two texts");

    console.log("ALL DONE");
}
