// A group that took no part in the match is undefined, as in JavaScript (TypeScriptCompiler#2125)
function main() {
    const m = "x".match(/(a)?x/)!;
    assert(m[1] === undefined && m.length == 2 && m[0] == "x", "an optional group");
    assert((m[1] ?? "dflt") == "dflt", "a default of its own");
    assert(m.toString() == "x,", "nothing in the text");

    const e = /(a)|(b)/.exec("b")!;
    assert(e[1] === undefined && e[2] == "b", "the other alternative");
    assert(/()x/.exec("x")![1] === "", "a group that matched nothing did match");

    const named = "k=".match(/(?<key>\w+)=(?<value>\w+)?/)!;
    const groups = named.groups!;
    assert(groups.key == "k" && groups.value === undefined, "by name");

    let texts = "";
    for (const one of "a1b".matchAll(/([a-z])(\d)?/g)) texts += (one[1] ?? "?") + (one[2] ?? "-");
    assert(texts == "a1b-", "matchAll");

    // lookbehind: the library's own matcher
    const behind = /(?<=(a)|(b))x/.exec("bx")!;
    assert(behind[1] === undefined && behind[2] == "b", "in a lookbehind");

    assert("a,b;c".split(/(,)|;/).length == 5, "split");
    assert("ab".replace(/(a)|(b)/g, (all, x, y) => "[" + (x ?? "") + (y ?? "") + "]") == "[a][b]", "replace");

    // a record whose values may be undefined holds one put in by a variable
    const record: { [name: string]: string | undefined } = {};
    record["none"] = m[1];
    record["some"] = m[0];
    assert(record["none"] === undefined && record["some"] == "x" && Object.keys(record).length == 2, "in a record");
    print("ALL DONE");
}
