// Set.entries() yields `[value, value]` for each value, as in JavaScript, and Map.entries() `[key, value]` tuples
// that JSON.stringify writes as arrays
const set1 = new Set<string>();
set1.add("x" + 1);
set1.add("y" + 2);
for (const entry of set1.entries()) console.log(`entry: ${entry[0]} = ${entry[1]}`);
for (const [a, b] of set1.entries()) console.log(a == b ? "same" : "different");

const map1 = new Map<string, number>();
map1.set("a", 1);
map1.set("b", 2);
console.log(JSON.stringify([...map1.entries()]));

console.log("ALL DONE");
