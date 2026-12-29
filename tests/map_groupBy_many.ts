// not own: a Map of arrays
// Map.groupBy: many groups in time that grows with the items, and the items of NaN, which equals nothing (#232)
const g = Map.groupBy([1, NaN, 2, NaN, 1], x => x);
assert(g.size == 3 && g.get(NaN)!.length == 2 && g.get(1)!.length == 2 && g.get(2)!.length == 1);

const items: number[] = [];
for (let i = 0; i < 20000; i++) items.push(i);
const many = Map.groupBy(items, (x, i) => "g" + (x * 7) % 10000);
assert(many.size == 10000);
let at = 0;
for (const [key, list] of many) {
    assert(key == "g" + (at * 7) % 10000 && list.length == 2 && list[0] == at && list[1] == at + 10000);
    at++;
}

print("ALL DONE");
