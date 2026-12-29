// localeCompare orders a space, punctuation and signs as Node does: before the digits and the letters, each a character
// of its own - a hyphen was skipped at first on Windows (#240)
const signs = " _-,;:!?.'\"()[]{}@*/\\&#%`^+<=>|~$09aAbBzZ";

function check(text: string, expected: string, what: string) {
    if (text != expected) {
        console.log("FAIL", what, text, expected);
        assert(false, what);
    }
}

function main() {
    for (let i = 1; i < signs.length; i++) {
        for (let j = 0; j < i; j++) {
            assert(signs[j].localeCompare(signs[i]) == -1, "before " + signs[j] + signs[i]);
            assert(signs[i].localeCompare(signs[j]) == 1, "after " + signs[j] + signs[i]);
        }
    }

    const words = ["co-op", "coop", "New-Haven", "new york", "a b", "co op", "ab", "a-b", "A-b", "a", "newark", "x_1", "x-1", "x1", "new"];
    const sorted = words.slice();
    sorted.sort((a: string, b: string) => a.localeCompare(b));
    check(sorted.join("|"), "a|a b|a-b|A-b|ab|co op|co-op|coop|new|new york|New-Haven|newark|x_1|x-1|x1", "sorted");
    assert("new york".localeCompare("New-Haven", "en-US") == -1, "a locale given");
    assert("ré-a".localeCompare("re a") == 1, "with an accent");
    assert("a-b".localeCompare("A b", undefined, { sensitivity: "base" }) == 1, "case aside");
    assert("a-b".localeCompare("a-b") == 0, "the same");
    assert("a-b".localeCompare("a-bc") == -1, "shorter");
    console.log("ALL DONE");
}

main();
