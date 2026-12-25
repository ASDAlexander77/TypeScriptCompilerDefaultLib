// localeCompare of two texts of ASCII letters and digits takes a short way (TypeScriptCompilerDefaultLib#201): it gives
// what the long way gives, which a call with options still takes
function sign(n: number): number {
    return n < 0 ? -1 : n > 0 ? 1 : 0;
}

function main() {
    // the order itself: letters first, case aside; a shorter text before a longer one; then lower case before upper
    assert("a".localeCompare("b") == -1, "a before b");
    assert("b".localeCompare("a") == 1, "b after a");
    assert("a".localeCompare("a") == 0, "equal");
    assert("a".localeCompare("A") == -1, "lower before upper");
    assert("A".localeCompare("a") == 1, "upper after lower");
    assert("B".localeCompare("a") == 1, "B after a, case aside");
    assert("a".localeCompare("B") == -1, "a before B");
    assert("ab".localeCompare("abc") == -1, "a shorter one first");
    assert("abc".localeCompare("ab") == 1, "a longer one after");
    assert("Ab".localeCompare("abc") == -1, "shorter first, whatever its case");
    assert("a1".localeCompare("aa") == -1, "a digit before a letter");
    assert("w10".localeCompare("w9") == -1, "digits by their characters");
    assert("aB".localeCompare("Ab") == -1, "the first letter that differs in case tells");
    assert("Zebra".localeCompare("apple") == 1, "Zebra after apple");
    assert("".localeCompare("a") == -1, "the empty text first");
    assert("a".localeCompare("") == 1, "and after nothing");
    assert("".localeCompare("") == 0, "two empty texts");

    // every pair of these both ways: the short way for letters and digits, the long way for the rest; with options
    // every pair goes the long way
    const texts = ["", "a", "A", "b", "B", "ab", "aB", "Ab", "AB", "abc", "abd", "a1", "a2", "1a", "10", "9", "09", "z",
        "Z", "zz", "w123", "w124", "W123", "apple", "Apple", "APPLE", "banana", "cherry", "x9y", "x9Y", "X9y",
        "a b", "a-b", "a_b", "ab ", " ab", "a.b", "a,b", "a'b", "it's", "its", "co-op", "coop", "résumé", "resume",
        "éclair", "eclair", "Zebra", "naïve", "naive", "a:b", "a/b", "(a)", "a+b", "a=b"];
    let pairs = 0;
    for (let i = 0; i < texts.length; i++) {
        for (let j = 0; j < texts.length; j++) {
            const short = texts[i].localeCompare(texts[j]);
            const long = texts[i].localeCompare(texts[j], "", {});
            if (short != long) {
                console.log("differs:", texts[i], texts[j], short, long);
            }

            assert(short == long, "the short way gives what the long way gives");
            assert(sign(short) == -sign(texts[j].localeCompare(texts[i])), "and the other way round gives the opposite");
            pairs++;
        }
    }

    assert(pairs == texts.length * texts.length, "every pair");

    // sorted with it
    const sorted = ["b", "B", "a", "A", "ab", "aB", "10", "9", "a1"].sort((x, y) => x.localeCompare(y));
    assert(sorted.join(",") == "10,9,a,A,a1,ab,aB,b,B", "a sort by localeCompare");

    console.log("ALL DONE");
}
