// A RegExp keeps the compiled program of its pattern and gives it to every match (TypeScriptCompilerDefaultLib#212):
// the same source with other flags is another program, a pattern that is not one still throws, and a RegExp made past
// the patterns the library keeps (1,024 of them) still matches, by its source and flags.
function main() {
    // the flags are part of what a program is
    const plain = /ab/;
    const anyCase = /ab/i;
    const every = /ab/g;
    assert(plain.test("xabx") && !plain.test("xABx"));
    assert(anyCase.test("xABx"));
    assert("abab".replace(plain, "-") == "-ab");
    assert("abab".replace(every, "-") == "--");
    assert("abab".replaceAll(every, "-") == "--");
    assert(new RegExp("ab").exec("xab")!.index == 1);
    assert(new RegExp("a.c", "s").test("a\nc") && !new RegExp("a.c").test("a\nc"));

    // two of one pattern keep their own lastIndex
    const first = /\d/g;
    const second = /\d/g;
    assert(first.exec("1 2 3")![0] == "1" && first.exec("1 2 3")![0] == "2");
    assert(second.exec("1 2 3")![0] == "1");
    assert(first.lastIndex == 3 && second.lastIndex == 1);

    // not a pattern
    let refused = 0;
    for (const source of ["(", "[a", "a**", "\\p{Nope}"]) {
        try {
            new RegExp(source, "u");
        } catch (e) {
            if (e instanceof SyntaxError) refused++;
        }
    }

    assert(refused == 4, "refused");

    // more patterns than are kept: each is made twice, and matches its own text only
    let matched = 0;
    let wrong = 0;
    for (let round = 0; round < 2; round++) {
        for (let k = 0; k < 1500; k++) {
            const re = new RegExp("^k" + k + "(\\d*)$");
            if (re.test("k" + k)) matched++;
            if (re.test("j" + k)) wrong++;
            const found = re.exec("k" + k + "7");
            if (found != null && found[1] == "7") matched++;
            if ("k" + k != ("k" + k).replace(re, "k" + k)) wrong++;
            if (("k" + k + " x").split(re).length != 1) wrong++;
        }
    }

    assert(matched == 6000, "matched");
    assert(wrong == 0, "wrong");
    console.log("ALL DONE");
}

main();
