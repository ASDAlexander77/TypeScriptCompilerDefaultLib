// new Array<number>(n) of a number variable: n elements, not one that is n (TypeScriptCompiler#1761)
function lengthOf(n: number) {
    return new Array<number>(n).length;
}

function main() {
    assert(lengthOf(4) == 4 && lengthOf(0) == 0, "a number");
    const n = 5;
    assert(new Array<number>(n).length == 5 && new Array<string>(n).length == 5, "an integer");
    const two = new Array<number>(1.5, 2.5);
    assert(two.length == 2 && two[0] == 1.5 && two[1] == 2.5, "two elements");
    const x = 7.5;
    const three = new Array<number>(x, x, 1);
    assert(three.length == 3 && three[2] == 1, "three elements");
    assert(new Array<string>("a").length == 1, "one string");
    const filled = new Array<number>(lengthOf(3)).fill(0.5);
    assert(filled.join() == "0.5,0.5,0.5", filled.join());
    print("ALL DONE");
}
