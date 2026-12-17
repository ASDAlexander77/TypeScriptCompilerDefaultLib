// a Map and a Set keep the order their entries were added in, whatever was deleted (TypeScriptCompiler#1679)
function keysOf(m: Map<string, number>): string {
    let r = "";
    for (const k of m.keys()) r += k;
    return r;
}

function main() {
    const m = new Map<string, number>([["a", 1], ["b", 2], ["c", 3]]);
    m.delete("a");
    m.set("a", 4);
    m.set("b", 5);
    assert(keysOf(m) == "bca" && m.get("b") == 5 && m.get("a") == 4 && m.size == 3);

    // many deleted and added: the gaps are closed on the way
    const n = new Map<int, int>();
    for (let i = 0; i < 10; i++) n.set(i, i);
    for (let i = 10; i < 1000; i++) {
        assert(n.delete(i - 10));
        n.set(i, i);
        assert(n.size == 10 && n.keys().next().value == i - 9);
    }

    let expected = 990;
    for (const [k, v] of n) {
        assert(k == expected && v == expected);
        expected++;
    }

    assert(expected == 1000 && n.get(995) == 995 && !n.has(989));

    // a worklist: what is added while it is iterated is visited, each once
    const s = new Set<int>([1]);
    let visited = 0;
    let sum = 0;
    for (const x of s) {
        s.delete(x);
        visited++;
        sum += x;
        if (x < 500) {
            s.add(x * 2);
            s.add(x * 2 + 1);
        }
    }

    assert(visited == 999 && sum == 499500 && s.size == 0);

    // cleared while it is iterated
    let text = "";
    const t = new Set<string>(["x", "y", "z"]);
    for (const v of t) {
        const last = v == "y";
        text += v;
        if (last) {
            t.clear();
            t.add("w");
        }
    }
    assert(text == "xyw" && t.size == 1);
    print("ALL DONE");
}

main();
