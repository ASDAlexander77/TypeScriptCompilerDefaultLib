// not own: a Map of a class's objects
// Map.delete and Set.delete let go of the key and the value at once (#231): what is left, its order and an iteration going
// on at the time are as before
class Item { n: number; constructor(n: number) { this.n = n; } }

function keysOf(m: Map<string, Item>): string { let r = ""; for (const k of m.keys()) r += k + ","; return r; }
function valuesOf(s: Set<string>): string { let r = ""; for (const v of s) r += v + ","; return r; }

function deleteWhileIterating() {
    const m = new Map<string, Item>();
    for (let i = 0; i < 12; i++) m.set("k" + i, new Item(i));

    // the one the loop is at, one behind and one ahead
    let r = "";
    for (const [k, v] of m) {
        m.delete(k);
        if (v.n == 4) { m.delete("k6"); m.delete("k1"); }
        r += k + ":" + v.n + ",";
    }
    assert(r == "k0:0,k1:1,k2:2,k3:3,k4:4,k5:5,k7:7,k8:8,k9:9,k10:10,k11:11,", r);
    assert(m.size == 0 && keysOf(m) == "");

    // all gone, and new ones added by the loop that emptied it
    m.set("a", new Item(1));
    let steps = 0;
    for (const [k, v] of m) {
        m.delete(k);
        if (steps++ < 40) m.set("n" + steps, new Item(v.n + 1));
    }
    assert(steps == 41 && m.size == 0, "added while emptied");

    const s = new Set<string>();
    for (let i = 0; i < 9; i++) s.add("v" + i);
    let t = "";
    s.forEach(v => { t += v; s.delete(v); if (v == "v3") { s.delete("v5"); s.add("w"); } });
    assert(t == "v0v1v2v3v4v6v7v8w" && s.size == 0, t);
}

function addedAgain() {
    const m = new Map<string, Item>();
    m.set("a", new Item(1)); m.set("b", new Item(2)); m.set("c", new Item(3));
    assert(m.delete("b") && !m.delete("b") && !m.has("b") && m.get("b") === undefined);
    m.set("b", new Item(4));
    assert(keysOf(m) == "a,c,b," && m.get("b")!.n == 4);
    assert(m.delete("a") && m.delete("b") && m.delete("c") && m.size == 0);
    m.set("c", new Item(5)); m.set("a", new Item(6));
    assert(keysOf(m) == "c,a," && m.get("a")!.n == 6 && m.get("c")!.n == 5);

    const s = new Set<string>(["x", "y", "z"]);
    assert(s.delete("x") && s.delete("z") && s.size == 1);
    s.add("x");
    assert(valuesOf(s) == "y,x,");
}

// against arrays kept the plain way
function model() {
    const m = new Map<string, Item>();
    const s = new Set<string>();
    const keys: string[] = [];
    const values: number[] = [];
    let seed = 7;
    const next = (n: number): number => { seed = (seed * 1103 + 12345) % 65536; return seed % n; };
    for (let i = 0; i < 4000; i++) {
        const key = "k" + next(i < 2000 ? 40 : 300);
        const at = keys.indexOf(key);
        if (next(5) < (i % 1000 < 500 ? 3 : 1)) {
            m.set(key, new Item(i));
            s.add(key);
            if (at < 0) { keys.push(key); values.push(i); } else values[at] = i;
        } else {
            assert(m.delete(key) == at >= 0 && s.delete(key) == at >= 0, "deleted");
            if (at >= 0) { keys.splice(at, 1); values.splice(at, 1); }
        }

        if (i % 97 == 0) {
            let j = 0;
            for (const [k, v] of m) { assert(k == keys[j] && v.n == values[j], "order"); j++; }
            assert(j == keys.length && m.size == j && s.size == j, "size");
            j = 0;
            for (const v of s) { assert(v == keys[j], "set order"); j++; }
        }
    }
}

deleteWhileIterating();
addedAgain();
model();
print("ALL DONE");
