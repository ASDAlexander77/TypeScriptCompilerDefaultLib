const map1 = new Map();

map1.set('0', 'foo');
map1.set(1, 'bar');

for (const entry of map1.entries()) console.log(`entry: ${entry[0]} = ${entry[1]}`);

console.log("ALL DONE");
