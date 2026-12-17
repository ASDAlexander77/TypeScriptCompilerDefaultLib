// not own
// The index of what RegExp.exec gives (TypeScriptCompiler#1706)

function main() {
    const re = /\d/g;
    let places = "";
    let e: RegExpExecArray | null;
    while ((e = re.exec("a1b2")) !== null) {
        places += e.index + " ";
    }

    assert(places == "1 3 ", "index of exec");

    const given: string[] | null = /(a)(b)/.exec("xab");
    assert(given !== null && given.length == 3 && given[2] == "b", "given as a string[]");
}

main();
print("ALL DONE");
