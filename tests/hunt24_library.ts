// The text of URI parts is made without Array.join of the program's elements (TypeScriptCompiler#2351)
function total(it: Iterable<number>): number {
    let sum = 0;
    for (const x of it) sum += x;
    return sum;
}

function same(got: string, wanted: string) {
    if (got != wanted) print("got: " + got + " wanted: " + wanted);
    assert(got == wanted, "a text differs");
}

function main() {
    assert(total([4, 5]) == 9, "an array");
    same(encodeURIComponent("a b&c"), "a%20b%26c");
    same(decodeURIComponent("a%20b%26c"), "a b&c");
    print("ALL DONE");
}
