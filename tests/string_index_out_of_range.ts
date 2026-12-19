// An index outside the string, as in JavaScript (TypeScriptCompiler#1951, #1958): `at` and codePointAt give undefined,
// charCodeAt NaN, charAt ""; only `at` counts a negative index from the end.
function main() {
    const s = "abc";
    assert(s.at(5) === undefined && s.at(-4) === undefined);
    assert(s.at(-1) == "c" && s.at(0) == "a");
    assert(s.codePointAt(5) === undefined && s.codePointAt(-1) === undefined);
    assert(s.codePointAt(0) == 97);
    assert(isNaN(s.charCodeAt(5)) && isNaN(s.charCodeAt(-1)));
    assert(s.charCodeAt(1) == 98);
    assert(s.charAt(-1) == "" && s.charAt(9) == "" && s.charAt(1) == "b");

    // a loop that stops where the string does
    let i = 0;
    let sum = 0;
    while (s.codePointAt(i) !== undefined) {
        sum += s.codePointAt(i)!;
        i++;
    }

    assert(i == 3 && sum == 294);
    print("ALL DONE");
}
