// substring and slice of the whole text, and trim of a text with no space at its ends, give the text itself: the
// result is the same text, and the text it was taken from is not changed by what is done with the result
// (TypeScriptCompiler#2592)
function same(text: string, expected: string) {
    if (text != expected) print("[" + text + "]", "[" + expected + "]");
    assert(text == expected);
}

function main() {
    const text = "Hello, world";

    // the whole
    same(text.substring(0), "Hello, world");
    same(text.substring(0, text.length), "Hello, world");
    same(text.substring(0, 100), "Hello, world");
    same(text.substring(-5, 100), "Hello, world");
    same(text.substring(100, 0), "Hello, world");
    same(text.slice(0), "Hello, world");
    same(text.slice(), "Hello, world");
    same(text.slice(-100), "Hello, world");
    same(text.slice(0, 100), "Hello, world");
    same(text.substr(0), "Hello, world");
    same(text.substr(0, 100), "Hello, world");

    // a part
    same(text.substring(1), "ello, world");
    same(text.substring(0, 5), "Hello");
    same(text.substring(5, 0), "Hello");
    same(text.substring(7, 12), "world");
    same(text.slice(-5), "world");
    same(text.slice(0, -1), "Hello, worl");
    same(text.slice(1, 2), "e");
    same(text.slice(3, 3), "");
    same(text.substring(4, 4), "");
    same("".substring(0), "");
    same("".slice(0), "");

    // what is appended to the result is not in the text it was taken from
    let whole = text.substring(0);
    whole += "!";
    same(whole, "Hello, world!");
    same(text, "Hello, world");
    let sliced = text.slice(0);
    sliced = sliced + sliced;
    same(sliced, "Hello, worldHello, world");
    same(text, "Hello, world");
    same(text.substring(0).toUpperCase(), "HELLO, WORLD");
    same(text, "Hello, world");

    // trim: nothing to take away
    same(text.trim(), "Hello, world");
    same(text.trimStart(), "Hello, world");
    same(text.trimEnd(), "Hello, world");
    same("x".trim(), "x");
    same("".trim(), "");
    same("".trimStart(), "");
    same("".trimEnd(), "");

    // each kind of space, at either end and inside
    same("  a b  ".trim(), "a b");
    same("\t\n\v\f\r a\tb \r\f\v\n\t".trim(), "a\tb");
    same("  a b  ".trimStart(), "a b  ");
    same("  a b  ".trimEnd(), "  a b");
    same(" \t ".trim(), "");
    same(" \t ".trimStart(), "");
    same(" \t ".trimEnd(), "");
    same("a ".trim(), "a");
    same(" a".trim(), "a");
    same("a ".trimStart(), "a ");
    same(" a".trimEnd(), " a");

    // a character that is not a space stays: a control character below the tab, one above the carriage return,
    // and the bytes of a letter past ASCII
    same("\x08a\x08".trim(), "\x08a\x08");
    same("\x0ea\x0e".trim(), "\x0ea\x0e");
    same("\x1fa\x1f".trim(), "\x1fa\x1f");
    same("äb ü".trim(), "äb ü");
    same(" äb ü ".trim(), "äb ü");
    same("é".trim(), "é");

    // many of them: the result of each is used after the next is made
    const words: string[] = [];
    for (let i = 0; i < 1000; i++) {
        words.push(i % 3 == 0 ? " w" + i + " " : "w" + i);
    }

    let total = 0;
    const trimmed: string[] = [];
    for (const word of words) {
        trimmed.push(word.trim());
    }

    for (let i = 0; i < 1000; i++) {
        assert(trimmed[i] == "w" + i);
        total += trimmed[i].length;
    }

    assert(total == 3890);

    print("ALL DONE");
}

main();
