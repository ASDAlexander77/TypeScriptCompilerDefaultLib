// Keys read in the order they are in are found where the last one was left: every other order, keys taken out and put in,
// and keys that are not there have to give what they did.
function check(n: int) {
    const d: Record<string, number> = {};
    for (let i = 0; i < n; i++) d["k" + i] = i;
    let sum = 0;
    for (const k in d) sum += d[k]!;
    for (const k in d) sum += d[k]!;
    assert(sum == n * (n - 1), "in order, twice");
    for (let i = n - 1; i >= 0; i--) assert(d["k" + i] == i, "backwards");
    for (let i = 0; i < n; i++) assert(d["k" + (i * 7) % n] == (i * 7) % n, "another order");
    assert(d["k0"] == 0 && d[""] === undefined && d["none"] === undefined, "not there");

    // taken out while they are read
    let seen = "";
    for (const k in d) {
        if (d[k] !== undefined && d[k]! % 3 == 1) delete d[k];
        else seen += k + " ";
        assert(d[""] === undefined, "no text of a gap");
    }

    for (let i = 0; i < n; i++) assert((d["k" + i] === undefined) == (i % 3 == 1), "taken out or not");
    d[""] = -1;
    d["5"] = 5;
    d["k1"] = 100;
    let after = "";
    for (const k in d) after += k + "=" + d[k] + " ";
    let expected = "5=5 ";
    for (let i = 0; i < n; i++) if (i % 3 != 1) expected += "k" + i + "=" + i + " ";
    assert(after == expected + "=-1 k1=100 ", "as they are now: " + after);
    assert(seen.length > 0, "seen");
}

check(3);
check(8);
check(9);
check(40);
check(200);
print("ALL DONE");
