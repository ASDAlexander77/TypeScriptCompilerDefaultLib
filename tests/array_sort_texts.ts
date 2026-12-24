// sort() of texts without a function: by the text, equal ones in the order they came (TypeScriptCompiler#2465)
function main() {
    const words = ["pear", "", "apple", "pear", "app", "Zoo", "apple2", "", "10", "9", "é"];
    let made: string[] = [];
    // each in a block of its own
    for (const w of words) { let t = ""; for (let i = 0; i < w.length; i++) t += w[i]; made.push(t); }
    made.sort();
    assert(made.join("|") == "||10|9|Zoo|app|apple|apple2|pear|pear|é", made.join("|"));
    const numbers = [10, 9, 1, 100, 9, 2];
    numbers.sort();
    assert(numbers.join() == "1,10,100,2,9,9", numbers.join());
    const one = ["b"];
    one.sort();
    assert(one[0] == "b");
    const many: string[] = [];
    for (let i = 0; i < 1000; i++) many.push("k" + (i * 7919) % 1000);
    many.sort();
    for (let i = 1; i < many.length; i++) assert(many[i - 1] < many[i], "in order");
    print("ALL DONE");
}

main();
