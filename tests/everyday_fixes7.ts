// then given an onRejected as well, which a promise that is a value never calls (TypeScriptCompiler#1914)
async function one() { return 1; }

function main() {
    let seen = 0;
    let rejected = 0;
    one().then((v) => { seen += v; }, (e) => { rejected++; });
    one().then((v) => v + 1).then((w) => { seen += w; }, (e) => { rejected++; });
    assert(seen == 3 && rejected == 0);

    print("ALL DONE");
}
