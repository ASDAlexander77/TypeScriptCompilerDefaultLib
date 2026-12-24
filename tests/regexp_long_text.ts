// A loop of matches over one text gives what it gave when every exec looked at the whole text again
// (TypeScriptCompilerDefaultLib#199): match, matchAll, split and replace tell exec once what the text is, ASCII or not,
// and a pattern with `.`, `[^...]`, `\S`, `\W` or `\D` takes a whole character past ASCII either way
function words(n: int, wide: boolean): string {
    const parts: string[] = [];
    for (let i = 0; i < n; i++) parts.push((wide && i % 7 == 3 ? "é" : "w") + (i % 100));
    return parts.join(" ");
}

function main() {
    const ascii = words(3000, false);
    const wide = words(3000, true);

    // a pattern that is the same for every text
    assert(ascii.match(/w\d+/g)!.length == 3000, "match of an ASCII text");
    assert(wide.match(/\d+/g)!.length == 3000, "match of digits in a text past ASCII");
    assert(ascii.split(/\s+/).length == 3000, "split of an ASCII text");
    assert(wide.split(/\s+/).length == 3000, "split of a text past ASCII");

    // a pattern that is another one for a text past ASCII
    assert(ascii.match(/\S+/g)!.length == 3000, "\\S+ of an ASCII text");
    assert(wide.match(/\S+/g)!.length == 3000, "\\S+ of a text past ASCII");
    assert(wide.match(/[^ ]+/g)![3] == "é3", "[^ ]+ gives the word with its é");
    assert(wide.split(/[^ é\d]+/).length == 2572, "split by a negated class");
    assert("aé b".match(/./g)!.length == 4, "a dot takes é whole");
    assert("aé b".match(/./g)![1] == "é", "the second character is é");
    assert("é".match(/^.$/) != null, "one character, not two bytes");
    assert("ab".match(/^.$/) == null, "two characters are not one");

    // matchAll, and exec by hand: each knows nothing of the text and asks
    let count = 0;
    let digits = 0;
    for (const m of wide.matchAll(/(\D)(\d+)/g)) {
        count++;
        digits += m[2]!.length;
    }

    assert(count == 3000, "matchAll finds each word");
    assert(digits == 5700, "and its digits");

    const re = /[^ ]+/g;
    count = 0;
    let last = "";
    while (true) {
        const m = re.exec(wide);
        if (m == null) break;
        count++;
        last = m[0]!;
    }

    assert(count == 3000, "exec in a loop");
    assert(last == "é99", "the last word");
    assert(re.lastIndex == 0, "lastIndex is 0 again");

    // the same RegExp over two texts, one of each kind, in turn
    const dot = /^(.)(.)/;
    assert(dot.exec("éa")![1] == "é", "past ASCII first");
    assert(dot.exec("ba")![1] == "b", "then ASCII");
    assert(dot.exec("aé")![2] == "é", "then past ASCII again");

    // test, global: from lastIndex on
    const t = /\S\d/g;
    count = 0;
    while (t.test(wide)) count++;
    assert(count == 3000, "test in a loop");

    // é behind the place a search starts at, ASCII from there on
    const tail = "é " + ascii;
    const from = /\S+/g;
    from.lastIndex = 3;
    assert(from.exec(tail)![0] == "w0", "a search that starts past the é");
    assert(from.lastIndex == 5, "and ends after the word");

    // replace with a function, which calls exec for each match
    const swapped = wide.replace(/(\S)(\d+)/g, (all: string, letter: string, number: string) => number + letter);
    assert(swapped.startsWith("0w 1w 2w 3é 4w"), "replace with a function");
    assert(swapped.length == wide.length, "of the same length");
    assert(wide.replace(/[^ ]+ ?/g, "").length == 0, "replace of every word");

    // sticky
    const sticky = /[^ ]+/y;
    sticky.lastIndex = 3;
    assert(sticky.test("w0 é1 w2"), "sticky at a word");
    assert(sticky.lastIndex == 6, "ends after é1");
    assert(!sticky.test("w0 é1 w2"), "sticky at a space");

    // nothing to find
    assert(ascii.match(/é/g) == null, "no match is null");
    assert("".split(/x/).length == 1, "split of an empty text");
    assert(/a/.exec("") == null, "exec of an empty text");
    assert(/^$/.test(""), "test of an empty text");

    console.log("ALL DONE");
}
