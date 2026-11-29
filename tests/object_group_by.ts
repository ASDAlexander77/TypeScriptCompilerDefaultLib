// Object.groupBy(items, f): a dictionary of arrays, each item in the array of the key f(item, index) gives, keys in
// the order they first come (TSLANG 229).
function main() {
    const g = Object.groupBy([1, 2, 3, 4, 5], (x) => x % 2 == 0 ? "even" : "odd");
    assert(g["even"].length == 2 && g["odd"].length == 3, "groupBy counts");
    assert(g["odd"][2] == 5, "groupBy order");

    const words = ["apple", "avocado", "banana"];
    const byLetter = Object.groupBy(words, (w, i) => w[0]);
    let keys = "";
    for (const k in byLetter) keys += k + byLetter[k].length;
    assert(keys == "a2b1", "groupBy keys in order");

    const byIndex = Object.groupBy(words, (w, i) => i < 2 ? "first" : "rest");
    assert(byIndex["first"].join(",") == "apple,avocado", "groupBy index");

    // an iterable that is not an array: spread through its [Symbol.iterator]() ([...set] was "can't estimate
    // element of array")
    const set = new Set<number>([1, 2, 3]);
    const spread = [...set];
    assert(spread.length == 3 && spread[2] == 3, "spread of a Set");
    const bySize = Object.groupBy(set, (n) => n > 1 ? "big" : "small");
    assert(bySize["big"].length == 2 && bySize["small"][0] == 1, "groupBy of a Set");
    const m = new Map<string, number>([["x", 1], ["y", 2]]);
    const entries = [...m];
    assert(entries.length == 2 && entries[1][0] == "y", "spread of a Map");
    console.log("ALL DONE");
}
