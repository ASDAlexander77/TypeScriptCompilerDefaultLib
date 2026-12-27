// Searches that take a shorter way (TypeScriptCompiler#2576): a pattern that can only match where the search starts
// is tried there alone, a search after another of the same pattern clears its groups and counters where they stand,
// a replace adds each match's replacement to the text it makes, and `match` of a "g" pattern takes each match's text
// out of the text searched. What they give is what they gave.
function main() {
    // `^...`: at the start or nowhere, however long the text
    let long = "";
    for (let i = 0; i < 2000; i++) long += "xw1";
    assert(!/^w1[0-9]+$/.test(long), "anchored, not at the start");
    assert(/^w1[0-9]+$/.test("w123"), "anchored");
    assert(!/^w1[0-9]+$/.test("w"), "anchored, too short");
    assert(!/^w1[0-9]+$/.test(""), "anchored, empty");
    assert(/^$/.test(""), "empty at the start");
    assert(/^(?:w|)$/.test(""), "may be empty");
    assert("aw1".search(/^w/) == -1, "search anchored");
    assert("w1".search(/^w/) == 0, "search anchored at 0");
    assert(/^w/m.test("a\nw"), "multiline is every line");
    assert("xw1\nw2".replace(/^w/gm, "W") == "xw1\nW2", "multiline replace");
    assert("w1w2".replace(/^w/g, "W") == "W1w2", "anchored global replace");
    assert("w1w2".split(/^w/).join("|") == "|1w2", "anchored split");

    // one pattern after another: groups and counters of the one before are not seen
    const pair = /(a)|(b)/;
    const first = pair.exec("a")!;
    assert(first[1] == "a" && first[2] === undefined, "first group");
    const second = pair.exec("b")!;
    assert(second[1] === undefined && second[2] == "b", "second group");
    const counted = /(?:ab){2,3}c/;
    assert(counted.test("ababc") && !counted.test("abc") && counted.test("abababc") && counted.test("xababc"), "counted");
    assert(/(x)(y)(z)/.exec("xyz")!.length == 4 && /q/.exec("q")!.length == 1 && /(x)(y)(z)/.exec("xyz")![3] == "z", "sizes");

    // replacements: as they are, and with every `$` form
    let text = "";
    for (let i = 0; i < 50; i++) text += "the cat sat on the mat 42 ";
    assert(text.replace(/[0-9]+/g, "#").length == text.length - 50, "digits");
    assert(text.replace(/\s+/g, "").length == text.length - 350, "spaces");
    assert("a1b22c".replace(/[0-9]+/g, "") == "abc", "nothing put in");
    assert("a1b22c".replace(/[0-9]+/g, "<$&>") == "a<1>b<22>c", "the match");
    assert("a1b22c".replace(/([a-z])([0-9]+)/g, "$2$1") == "1a22bc", "groups");
    assert("a1b".replace(/[0-9]/g, "$$") == "a$b", "a dollar");
    assert("a1b".replace(/[0-9]/g, "[$`|$']") == "a[a|b]b", "before and after");
    assert("a1b".replace(/[0-9]/g, "$3$x$") == "a$3$x$b", "no such form");
    assert("abc".replace(/x*/g, "-") == "-a-b-c-", "empty matches");
    assert("a1b22c".replace(/[0-9]+/, "#") == "a#b22c", "the first only");
    assert("a1b22c".replace(/(?<n>[0-9]+)/g, "[$<n>]") == "a[1]b[22]c", "named");
    const big = "x".repeat(300);
    assert("a1b".replace(/[0-9]/g, big).length == 302, "longer than the text");

    // every match as text
    let pairs = "";
    for (let i = 0; i < 100; i++) pairs += "k" + i + "=v" + (i * 3) + ";";
    const keys = pairs.match(/k[0-9]+/g)!;
    assert(keys.length == 100 && keys[0] == "k0" && keys[99] == "k99" && keys.index == -1, "keys");
    assert(pairs.match(/q[0-9]+/g) == null, "none");
    assert("abc".match(/x*/g)!.length == 4 && "abc".match(/x*/g)![0] == "", "empty matches of a match");
    assert("héllo wörld".match(/[^ ]+/g)!.join("|") == "héllo|wörld", "past ASCII");
    assert("aXbXc".match(/x/gi)!.join("") == "XX", "case ignored");
    const sticky = /a/gy;
    assert("aab".match(sticky)!.join("") == "aa" && sticky.lastIndex == 0, "sticky and global");
    const re = /b/g;
    re.lastIndex = 5;
    assert("abcabc".match(re)!.length == 2 && re.lastIndex == 0, "lastIndex is not where it starts");

    print("ALL DONE");
}
