// xs[Symbol.iterator]() of numbers and strings, in every memory model (TypeScriptCompiler#2433: of objects -mm=own refuses
// it, as it does values())
function main() {
    const numbers = [1, 2];
    let sum = 0;
    const each = numbers[Symbol.iterator]();
    let step = each.next();
    while (!step.done) {
        sum += step.value;
        step = each.next();
    }

    assert(sum == 3);

    // for...of of arrays needs no iterator
    const rows: number[][] = [[1], [2, 3]];
    let count = 0;
    for (const row of rows) count += row.length;
    assert(count == 3);
}

main();
console.log("ALL DONE");
