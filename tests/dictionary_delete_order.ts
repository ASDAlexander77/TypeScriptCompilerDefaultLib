// A dictionary's keys after many are deleted and added, array indexes first and ascending, the others as they were added
// (#230): the order is made when it is asked for
type D = { [k: string]: number };

function text(d: D): string { let r = ""; for (const k in d) r += k + "=" + d[k] + ","; return r; }

function small() {
    const d: D = {};
    d["b"] = 1; d["10"] = 2; d["9"] = 3; d["a"] = 4; d["2"] = 5;
    assert(text(d) == "2=5,9=3,10=2,b=1,a=4,", text(d));
    delete d["9"]; delete d["b"];
    assert(text(d) == "2=5,10=2,a=4,");
    d["b"] = 6; d["1"] = 7;
    assert(text(d) == "1=7,2=5,10=2,a=4,b=6,");
    assert(Object.keys(d).join() == "1,2,10,a,b" && Object.values(d).join() == "7,5,2,4,6");
}

function emptyKey() {
    const d: D = {};
    for (let i = 0; i < 40; i++) d["k" + i] = i;
    d[""] = 100;
    for (let i = 0; i < 20; i++) delete d["k" + i * 2];
    assert(d[""] == 100 && Object.keys(d).length == 21 && Object.keys(d)[20] == "");
    delete d[""];
    assert(!("" in d) && Object.keys(d).length == 20);
    d[""] = 5;
    assert(d[""] == 5 && Object.keys(d)[20] == "" && !("k0" in d) && "k1" in d);
}

function deletedWhileIterating() {
    const d: D = {};
    for (let i = 0; i < 100; i++) d["k" + i] = i;
    let sum = 0;
    for (const k in d) { sum += d[k]; delete d[k]; }
    assert(sum == 4950 && Object.keys(d).length == 0 && text(d) == "");
    d["z"] = 1; d["3"] = 2;
    assert(text(d) == "3=2,z=1,");
}

function numbers() {
    const up: { [k: number]: number } = {}, down: { [k: number]: number } = {};
    for (let i = 0; i < 3000; i++) { up[i] = i * 2; down[2999 - i] = i; }
    const u = Object.keys(up), w = Object.keys(down);
    assert(u.length == 3000 && w.length == 3000);
    for (let i = 0; i < 3000; i++) assert(u[i] == "" + i && w[i] == "" + i && up[i] == i * 2 && down[i] == 2999 - i);
}

// against the order worked out from arrays kept the plain way
function model() {
    const d: D = {};
    const names: string[] = [], nameValues: number[] = [], indexes: number[] = [], indexValues: number[] = [];
    let seed = 11;
    const next = (n: number): number => { seed = (seed * 1103 + 12345) % 65536; return seed % n; };
    for (let i = 0; i < 5000; i++) {
        const numeric = next(2) == 0;
        const n = next(120);
        const key = numeric ? "" + n : "k" + n;
        const add = next(6) < (i % 1000 < 500 ? 4 : 2);
        if (numeric) {
            let at = 0;
            while (at < indexes.length && indexes[at] < n) at++;
            const there = at < indexes.length && indexes[at] == n;
            assert((key in d) == there, "in");
            if (add) { if (there) indexValues[at] = i; else { indexes.splice(at, 0, n); indexValues.splice(at, 0, i); } }
            else if (there) { indexes.splice(at, 1); indexValues.splice(at, 1); }
        } else {
            const at = names.indexOf(key);
            assert((key in d) == at >= 0, "in");
            if (add) { if (at >= 0) nameValues[at] = i; else { names.push(key); nameValues.push(i); } }
            else if (at >= 0) { names.splice(at, 1); nameValues.splice(at, 1); }
        }

        if (add) d[key] = i; else delete d[key];
        if (i % 61 == 0) {
            let expected = "";
            for (let j = 0; j < indexes.length; j++) expected += indexes[j] + "=" + indexValues[j] + ",";
            for (let j = 0; j < names.length; j++) expected += names[j] + "=" + nameValues[j] + ",";
            assert(text(d) == expected, "order");
        }
    }
}

small();
emptyKey();
deletedWhileIterating();
numbers();
model();
print("ALL DONE");
