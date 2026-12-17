// The match of a regular expression: its index, input and groups, and an array of strings (TypeScriptCompiler#1706)

function words(s: string): string[] {
    return s.match(/\w+/g) || [];
}

function joined(parts: string[]) {
    let r = "";
    for (const p of parts) r += p + ";";
    return r;
}

function numbered(n: number) {
    const text = "n" + n + " of " + n * 2;
    return text.match(/\d+/)!;
}

function main() {
    const outlives = numbered(12);
    const other = numbered(345);
    assert(outlives.input == "n12 of 24" && outlives[0] == "12" && other.input == "n345 of 690", "a text that is gone");

    const m = "ab12 c3".match(/([a-z]+)(\d+)/)!;
    assert(m.index == 0 && m.input == "ab12 c3", "index and input");
    assert(m[0] == "ab12" && m[1] == "ab" && m[2] == "12" && m.length == 3, "the groups by number");
    assert("a1".match(/\d/)!.index == 1, "index of match");
    assert("abc".match(/\d/) == null, "no match");

    const [all, letters, digits] = "x7".match(/([a-z])(\d)/)!;
    assert(all == "x7" && letters == "x" && digits == "7", "destructuring");

    let found = "";
    for (const one of "a1b22".matchAll(/\d+/g)) {
        found += one[0] + "@" + one.index + " ";
    }

    assert(found == "1@1 22@3 ", "matchAll");

    const kept = [..."a1b22".matchAll(/[a-z](\d+)/g)];
    assert(kept.length == 2 && kept[0][1] == "1" && kept[1][1] == "22", "kept after the loop");
    assert(kept[0].index == 0 && kept[1].index == 2, "each has its index");

    assert(words("to be").length == 2 && words("...").length == 0, "|| [] and a declared string[]");
    const none = "abc".match(/\d/) ?? [];
    assert(none.length == 0, "?? []");

    const all3 = "a b c".match(/[a-z]/g)!;
    assert(all3.length == 3 && joined(all3) == "a;b;c;", "given as a string[]");
    assert(all3.map(w => w + "!").join(" ") == "a! b! c!" && all3.join("-") == "a-b-c", "methods of an array");
    assert(all3.includes("b") && all3.slice(1).length == 2 && "" + all3 == "a,b,c", "more of them");

    const groups = "on 2026-12".match(/(?<year>\d+)-(?<month>\d+)/)!.groups!;
    assert(groups["year"] == "2026" && groups["month"] == "12", "named groups");

    let first = "";
    let second = "";
    [, first, second] = "p9".match(/([a-z])(\d)/)!;
    assert(first == "p" && second == "9", "assigned by a pattern");

    const chosen = "a1".match(/\d/) ? "a1".match(/\d/)!.length : 0;
    assert(chosen == 1, "in a condition");
}

main();
print("ALL DONE");
