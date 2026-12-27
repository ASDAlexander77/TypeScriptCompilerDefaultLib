// not own
// A key is its text (TypeScriptCompiler#2564): an object's names are found by a literal and by a text made while the
// program runs alike.

function main() {
    const o: any = { alpha: 1, beta: 2 };
    let alpha = "al";
    alpha += "pha";
    assert(o[alpha] == 1 && o["be" + "ta".substring(0, 2)] == 2, "made keys");
    assert(o[alpha] == 1 && o.alpha == 1 && o["alpha"] == 1, "hash found");
    assert(o[alpha + 1] == undefined && o["alph"] == undefined, "other texts");
    assert(Object.keys(o).length == 2);

    print("ALL DONE");
}

main();
