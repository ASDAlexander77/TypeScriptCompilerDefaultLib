// toString(radix) writes its digits into one text and toFixed makes its text by integer arithmetic
// (TypeScriptCompilerDefaultLib#205); the texts are JavaScript's
function main() {
    // toString(radix)
    assert((255).toString(16) == "ff" && (255).toString(2) == "11111111" && (255).toString(36) == "73", "255");
    assert((0).toString(2) == "0" && (-0).toString(16) == "0" && (1).toString(36) == "1", "0 and 1");
    assert((-255).toString(16) == "-ff" && (-1).toString(2) == "-1", "negative");
    assert((35).toString(36) == "z" && (36).toString(36) == "10" && (1295).toString(36) == "zz", "radix 36");
    assert((10.5).toString(2) == "1010.1" && (0.5).toString(16) == "0.8" && (-0.75).toString(2) == "-0.11", "a fraction that ends");
    assert((255.9375).toString(16) == "ff.f" && (0.015625).toString(8) == "0.01", "a fraction in 16 and 8");
    assert((9007199254740991).toString(16) == "1fffffffffffff", "2 ** 53 - 1");
    assert((9007199254740991).toString(2) == "11111111111111111111111111111111111111111111111111111", "53 ones");
    assert((9007199254740992).toString(16) == "20000000000000" && (1e21).toString(16) == "3635c9adc5dea00000", "2 ** 53 and above");
    assert((4294967296).toString(16) == "100000000" && (4294967295).toString(16) == "ffffffff", "around 2 ** 32");
    assert((0.1).toString(3).startsWith("0.0022002200220022"), "a fraction that does not end is cut");
    assert((1 / 0).toString(16) == "Infinity" && (0 / 0).toString(2) == "NaN", "not finite");
    assert((1234.5).toString(10) == "1234.5" && (1234.5).toString() == "1234.5", "radix 10");
    // every value of a range, back through parseInt
    for (const radix of [2, 3, 5, 8, 16, 27, 36]) {
        for (let i = 0; i < 3000; i += 7) {
            assert(parseInt(i.toString(radix), radix) == i, "there and back");
            assert(parseInt((-i).toString(radix), radix) == -i, "there and back, negative");
        }
    }

    // toFixed
    assert((0).toFixed(0) == "0" && (0).toFixed(2) == "0.00" && (-0).toFixed(1) == "0.0", "zero");
    assert((1.005).toFixed(2) == "1.00" && (1.45).toFixed(1) == "1.4" && (8.345).toFixed(2) == "8.35", "a little under and over a tie");
    assert((1.255).toFixed(2) == "1.25" && (1.0049999).toFixed(3) == "1.005", "more of them");
    assert((2.5).toFixed(0) == "3" && (-2.5).toFixed(0) == "-3" && (0.5).toFixed(0) == "1" && (1.5).toFixed(0) == "2", "a tie goes away from zero");
    assert((0.125).toFixed(2) == "0.13" && (0.375).toFixed(2) == "0.38" && (-0.125).toFixed(2) == "-0.13", "ties in the second digit");
    assert((-0.001).toFixed(2) == "-0.00" && (0.000001).toFixed(2) == "0.00", "rounds to zero");
    assert((123.456).toFixed(0) == "123" && (123.456).toFixed(1) == "123.5" && (123.456).toFixed(5) == "123.45600", "123.456");
    assert((0.99).toFixed(1) == "1.0" && (9.999).toFixed(2) == "10.00" && (99.5).toFixed(0) == "100", "a carry into a new digit");
    assert((1e20).toFixed(2) == "100000000000000000000.00" && (1e21).toFixed(2) == "1e+21", "large");
    assert((1234567.891).toFixed(3) == "1234567.891" && (0.1).toFixed(15) == "0.100000000000000", "many digits");
    assert((0.1).toFixed(20) == "0.10000000000000000555", "more digits than integers write");
    assert((9007199254740991).toFixed(0) == "9007199254740991" && (4503599627370495.5).toFixed(0) == "4503599627370496", "near 2 ** 53");
    assert((1 / 0).toFixed(2) == "Infinity" && (0 / 0).toFixed(2) == "NaN", "not finite");
    assert((5).toFixed() == "5" && (5.5).toFixed() == "6", "no digits given");
    // against the digits of an integer: i / 100 written with 2 digits is i's digits with a point
    for (let i = 0; i < 20000; i += 3) {
        const text = (i / 100).toFixed(2);
        const want = Math.floor(i / 100) + "." + (i % 100 < 10 ? "0" : "") + (i % 100);
        assert(text == want, "i / 100");
    }

    console.log("ALL DONE");
}
main();
