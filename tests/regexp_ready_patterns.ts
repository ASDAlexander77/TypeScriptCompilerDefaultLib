// A thread keeps the patterns it matched with last ready for its next match (#212). The matches stay those of each
// RegExp: with more patterns than are kept, the same source under other flags, a lookbehind pattern, and a pattern that
// is another one for a text with characters past ASCII.
function main() {
    // more patterns than are kept ready, used in turn
    const letters = ["a", "b", "c", "d", "e", "f", "g"];
    const res = [/a(\d)/, /b(\d)/, /c(\d)/, /d(\d)/, /e(\d)/, /f(\d)/, /g(\d)/];
    for (let round = 0; round < 40; round++) {
        for (let i = 0; i < res.length; i++) {
            const digit = "" + (round % 10);
            assert(res[i].test(letters[i] + digit), "its own letter");
            assert(!res[i].test(letters[(i + 1) % res.length] + digit), "not the next one's");
            const m = res[i].exec("x" + letters[i] + digit);
            assert(m != null && m.index == 1 && m[0] == letters[i] + digit && m[1] == digit, "exec");
        }
    }

    // the same source under other flags
    const exact = /abc/, anyCase = /abc/i, global = /abc/g;
    for (let i = 0; i < 20; i++) {
        assert(exact.test("abc") && !exact.test("ABC"), "exact");
        assert(anyCase.test("abc") && anyCase.test("ABC"), "any case");
        global.lastIndex = 0;
        assert(global.test("abcabc") && global.lastIndex == 3 && global.test("abcabc") && global.lastIndex == 6 && !global.test("abcabc"), "global");
    }

    // a lookbehind pattern, made once and matched with again
    const price = /(?<=\$)(\d+)/, notPrice = /(?<!\$)\b\d+/;
    for (let i = 0; i < 20; i++) {
        const m = price.exec("cost $" + (40 + i) + " for 7");
        assert(m != null && m[0] == "" + (40 + i) && m[1] == m[0] && m.index == 6, "after the dollar");
        assert(!price.test("cost 42"), "no dollar");
        const n = notPrice.exec("cost $42 for 7");
        assert(n != null && n[0] == "7", "not after the dollar");
        assert("a$1 b$22".replace(/(?<=\$)\d+/g, "#") == "a$# b$#", "replace");
    }

    // a pattern that is another for a text past ASCII: both kinds of text in turn
    const one = /^.$/, notWord = /\W+/g;
    for (let i = 0; i < 20; i++) {
        assert(one.test("a") && one.test("é") && !one.test("ab") && !one.test("éé") && one.test("z"), "one character");
        assert("a é b".replace(notWord, "-") == "a-b" && "a  b".replace(notWord, "-") == "a-b", "what is no word character");
    }

    // a test in between does not change what an exec found
    const pair = /(\w)(\w)/;
    const found = pair.exec("ab");
    assert(pair.test("xy") && /(\d)(\d)(\d)/.test("123"), "tests in between");
    assert(found != null && found[0] == "ab" && found[1] == "a" && found[2] == "b" && found.length == 3, "the exec's own results");

    // global loops over two patterns at once
    const words = /\w+/g, digits = /\d/g;
    let wordCount = 0, digitCount = 0;
    const text = "one 22 three 4";
    for (;;) {
        const w = words.exec(text);
        if (w == null) break;
        wordCount++;
        digits.lastIndex = 0;
        const part = w[0];
        while (digits.test(part)) digitCount++;
    }

    assert(wordCount == 4 && digitCount == 3, "nested loops");
    assert("a1b22c".split(/\d+/).join("|") == "a|b|c" && "x".match(/y/) == null, "split and match");

    console.log("ALL DONE");
}
