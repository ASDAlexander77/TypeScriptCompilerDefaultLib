// A key is its text, whoever made it and however (TypeScriptCompiler#2564): a literal and a text made while the
// program runs meet in a Map, a Set and a dictionary; a text made longer in place is another key; keys of every length
// - the hash takes eight bytes a step and what is left in one, the comparison words of up to 32 bytes - are found, and
// one a character apart is not.

function built(parts: string[]): string {
    let text = "";
    for (const part of parts) text += part;
    return text;
}

function main() {
    const m = new Map<string, number>();
    m.set("alpha", 1);
    m.set("", 2);
    m.set("b", 3);
    m.set("a-longer-key-of-text", 4);
    m.set("ключ", 5);

    const alpha = built(["al", "pha"]);
    const long = "a-longer-key-" + "of-text".substring(0, 7);
    const n = 5;
    assert(m.get(alpha) == 1, "appended");
    assert(m.get(alpha) == 1, "appended, hash found");
    assert(m.get(built([])) == 2, "empty");
    assert(m.get("xbx"[1]) == 3, "one character");
    assert(m.get("xbx".charAt(1)) == 3, "charAt");
    assert(m.get(long) == 4, "concat");
    assert(m.get(`a-longer-key-of-${"text"}`) == 4, "template");
    assert(m.get("клю" + "ч") == 5, "not ASCII");
    assert(m.get("ALPHA".toLowerCase()) == 1, "library's text");
    assert(m.get(" alpha ".trim()) == 1, "trim");
    assert(m.get("alpha,beta".split(",")[0]) == 1, "split");
    assert(m.get(["al", "pha"].join("")) == 1, "join");
    assert(m.get(JSON.parse("\"alpha\"")) == 1, "JSON");
    assert(m.get("alpha" + n) == undefined, "another text");
    assert(!m.has("alph"), "a shorter text");

    // keys made while the program runs, found by literals
    const made = new Map<string, number>();
    for (let i = 0; i < 300; i++) made.set("k" + i, i);
    assert(made.get("k0") == 0 && made.get("k7") == 7 && made.get("k299") == 299, "literal finds a made key");
    assert(made.size == 300);
    let sum = 0;
    for (let i = 0; i < 300; i++) sum += made.get(`k${i}`)!;
    assert(sum == 44850, "every key found");
    for (const key of made.keys()) sum -= made.get(key)!;
    assert(sum == 0, "by its own key");

    // a text made longer in place is another key, with another hash
    let grow = "k";
    const grown = new Map<string, number>();
    for (let i = 0; i < 40; i++) {
        grown.set(grow, i);
        assert(grown.get(grow) == i, "as it is now");
        grow += "5";
    }

    assert(grown.size == 40);
    assert(grown.get("k") == 0 && grown.get("k5") == 1 && grown.get("k55555") == 5, "each length a key");
    assert(!grown.has(grow), "the last one was never set");

    // every length up to past two steps of the longest words, a character apart at every place
    const byLength = new Map<string, number>();
    const letters = "abcdefghijklmnopqrstuvwxyz";
    const texts: string[] = [];
    for (let length = 0; length < 140; length++) {
        let text = "";
        for (let i = 0; i < length; i++) text += letters[i % 26];
        texts.push(text);
        byLength.set(text, length);
    }

    assert(byLength.size == 140, "each length a key");
    for (let length = 0; length < 140; length++) {
        let again = "";
        for (let i = 0; i < length; i++) again += letters[i % 26];
        assert(byLength.get(again) == length, "found by a text made again");
        assert(byLength.get(texts[length]) == length, "found by itself");
        for (let at = 0; at < length; at += 1 + (length >> 4)) {
            const other = again.substring(0, at) + "#" + again.substring(at + 1);
            assert(other.length == length && !byLength.has(other), "a character apart is another key");
        }
    }

    // many keys that differ little: all kept, all found
    const many = new Map<string, number>();
    for (let i = 0; i < 20000; i++) many.set("item-" + i, i);
    assert(many.size == 20000);
    let found = 0;
    for (let i = 0; i < 20000; i++) if (many.get("item-" + i) == i) found++;
    assert(found == 20000, "every one of many keys");
    assert(!many.has("item-20000") && !many.has("item-") && !many.has("item--1"));
    for (let i = 0; i < 20000; i += 2) many.delete("item-" + i);
    assert(many.size == 10000 && many.get("item-1") == 1 && !many.has("item-2"), "after deletes");

    const s = new Set<string>();
    s.add(alpha);
    s.add("k" + n);
    assert(s.has("alpha") && s.has("k5") && !s.has("k6"), "Set");
    s.add("alpha");
    assert(s.size == 2, "one key");

    const d: Record<string, number> = {};
    d[alpha] = 7;
    d["k" + n] = 8;
    assert(d["alpha"] == 7 && d["k5"] == 8 && d.alpha == 7, "dictionary");
    d.alpha = 9;
    assert(d[alpha] == 9, "dictionary, by name");

    print("ALL DONE");
}

main();
