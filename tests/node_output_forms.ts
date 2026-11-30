// @strict-null false
// What a comparison of programs' output with Node's found (2026-11-30):
// - Math.round rounded a half away from zero (C's round): Math.round(-2.5) was -3, JavaScript's is -2
// - parseFloat gave 0 where the text has no number ("abc"; JavaScript's is NaN), and read hexadecimal
// - console.log of a null string read through it (a crash); "%s" and the other placeholders were printed as they are
// - console.log printed a value as String() makes it: a string[] as `a,b`, a tuple as `{ 1, 'a' }`

function check(condition: boolean, message: string) {
    if (!condition) {
        console.log("fail:", message);
        assert(false, message);
    }
}

function testRound() {
    check(Math.round(-2.5) == -2, "Math.round(-2.5) is -2");
    check(Math.round(2.5) == 3, "Math.round(2.5) is 3");
    check(Math.round(-3.7) == -4, "Math.round(-3.7) is -4");
    check(Math.round(0.49999999999999994) == 0, "the largest double below 0.5 rounds to 0");
    const negativeZero = Math.round(-0.4);
    check(negativeZero == 0 && 1 / negativeZero < 0, "Math.round(-0.4) is -0");
    check(isNaN(Math.round(Number.NaN)), "NaN is NaN");
    check(Math.round(Number.POSITIVE_INFINITY) == Number.POSITIVE_INFINITY, "Infinity is Infinity");
}

function testParseFloat() {
    check(isNaN(parseFloat("abc")), "no number is NaN");
    check(isNaN(parseFloat("")), "an empty text is NaN");
    check(parseFloat("12px") == 12, "the number at the start");
    check(parseFloat("  -2.5e1x") == -25, "after white space, with an exponent");
    check(parseFloat(".5") == 0.5, "a fraction");
    check(parseFloat("0x10") == 0, "no hexadecimal");
    check(parseFloat("-Infinity") == Number.NEGATIVE_INFINITY, "-Infinity");
    check(isNaN(parseFloat("inf")), "only Infinity spelled so");
}

function testNumber() {
    check(isNaN(Number("abc")), "Number('abc') is NaN");
    check(Number("") == 0, "Number('') is 0");
    check(Number(" 42 ") == 42, "white space around it");
    check(isNaN(Number("12px")), "anything after it");
}

function testConsole() {
    // printed, not checked here: these crashed or printed the placeholders
    let nothing: string = null;
    console.log(nothing, "after a null string");
    console.log("%s has %d items (%i%%)", "the list", 3, 42.9, "and more");
    const names: string[] = [];
    names.push("x");
    console.log(names, [1, "a"], { a: 1, b: [2, 3] });
}

testRound();
testParseFloat();
testNumber();
testConsole();

console.log("ALL DONE");
