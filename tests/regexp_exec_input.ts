// exec's result gives the searched text as its input, in every model; under -mm=own it is lent to the result, not
// copied for every match (TypeScriptCompilerDefaultLib#207), and made a text of its own when asked for
function words(n: int): string {
    let text = "";
    for (let i = 0; i < n; i++) {
        if (i > 0) text += " ";
        text += "w" + i;
    }

    return text;
}

function main() {
    const s = "w1 w22 w333";
    const re = /w(\d+)/g;
    const found: string[] = [];
    let at = 0;
    while (true) {
        const m = re.exec(s);
        if (m == null) break;
        assert(m.input == s, "input is the searched text");
        assert(m.input.length == 11, "all of it");
        assert(m.index == at, "where the match starts");
        found.push(m[1] ?? "?");
        at += (m[0] ?? "").length + 1;
    }

    assert(found.join("|") == "1|22|333", "every match, with its group");
    assert(re.lastIndex == 0, "lastIndex is back at 0 after the last one");

    // the input read is a text of its own: it stays when another text is searched
    const once = /b+/;
    const first = once.exec("aabbcc");
    assert(first != null, "a match");
    const kept = first!.input;
    const second = once.exec("xbx");
    assert(second != null && second!.input == "xbx", "the second text");
    assert(kept == "aabbcc", "the first input is as it was");

    // no match, an empty text, a match of nothing
    assert(/z/.exec("abc") == null, "no match");
    const empty = /^/.exec("");
    assert(empty != null && empty!.input == "" && empty!.index == 0, "an empty text");
    const wide = /é+/.exec("caféé au lait");
    assert(wide != null && wide!.input == "caféé au lait" && wide![0] == "éé", "a text of wide characters");

    // a long text searched to its end: every result knows its input
    const long = words(3000);
    const all = /w\d+/g;
    let count = 0;
    let lengths = 0;
    while (true) {
        const m = all.exec(long);
        if (m == null) break;
        count++;
        if (count % 500 == 0) lengths += m.input.length;
    }

    assert(count == 3000, "3000 words");
    assert(lengths == 6 * long.length, "the input of every 500th");

    // match and matchAll give it too
    const one = "a1b2".match(/\d/);
    assert(one != null && one!.input == "a1b2" && one!.index == 1, "match");
    let inputs = 0;
    for (const m of "a1b2".matchAll(/\d/g)) {
        if (m.input == "a1b2") inputs++;
    }

    assert(inputs == 2, "matchAll");

    console.log("ALL DONE");
}
main();
