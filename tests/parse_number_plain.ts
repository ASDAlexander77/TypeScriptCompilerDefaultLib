// parseFloat and parseInt read a plain number themselves (#211): a sign, digits and a point, with no exponent, up to 15
// digits for parseFloat and nine for parseInt. Every other text goes to strtod and strtol as before, and both ways give
// the same numbers.
function same(a: number, b: number) { return a == b || (a != a && b != b); }

function main() {
    const texts = ["42", "-3.25", "0.001", "+7", ".5", "5.", "-.5", "000123", "12px", "  -3.25abc", "1.5.3", "1_000",
        "123456789012345", "1234567890123456", "1234567890123456789", "0.1", "0.30000000000000004", "99999999999999.9",
        "0.000000000000001", "123.456789012345", "4.35", "2.675", "1.005", "1e3", "1E-3", "1e", "1.5e+2x", "0x10", "abc",
        "", " ", "-", "+", ".", "-.", "Infinity", "-Infinityx", "Infinit", "\t\n 8", "7 8", "1.7976931348623157e308"];
    const wants = [42, -3.25, 0.001, 7, 0.5, 5, -0.5, 123, 12, -3.25, 1.5, 1,
        123456789012345, 1234567890123456, 1234567890123456789, 0.1, 0.30000000000000004, 99999999999999.9,
        0.000000000000001, 123.456789012345, 4.35, 2.675, 1.005, 1000, 0.001, 1, 150, 0, NaN,
        NaN, NaN, NaN, NaN, NaN, NaN, Infinity, -Infinity, NaN, 8, 7, 1.7976931348623157e308];
    assert(texts.length == wants.length, "as many numbers as texts");
    for (let i = 0; i < texts.length; i++) {
        const n = parseFloat(texts[i]);
        if (!same(n, wants[i])) console.log("parseFloat", texts[i], n, wants[i]);
        assert(same(n, wants[i]), "parseFloat");
    }

    assert(1 / parseFloat("-0") == -Infinity && 1 / parseFloat("0") == Infinity && 1 / parseFloat("-0.0x") == -Infinity, "the sign of zero");

    // every text of three decimals reads as the number that is written back as it
    let bad = 0;
    for (let i = 0; i < 200000; i++) {
        const whole = (i * 7919) % 1000000, part = i % 1000;
        const text = whole + "." + (part < 10 ? "00" : part < 100 ? "0" : "") + part;
        const n = parseFloat(text);
        const written = part == 0 ? "" + whole : part % 100 == 0 ? whole + "." + (part / 100) : part % 10 == 0 ? text.substring(0, text.length - 1) : text;
        if ("" + n != written) bad++;
    }

    assert(bad == 0, "three decimals");

    const ints = ["42", "-42", "+42", "  42  ", "42px", "", "abc", "-", "- 5", "5-", "1e3", "0012", "123456789", "-123456789",
        "1234567890", "2147483647", "-2147483648", "000000000012", "0x1f", "-0x1F", "0", "-0", "9", "\t\n7"];
    const intWants = [42, -42, 42, 42, 42, 0, 0, 0, 0, 5, 1, 12, 123456789, -123456789,
        1234567890, 2147483647, -2147483648, 12, 31, -31, 0, 0, 9, 7];
    assert(ints.length == intWants.length, "as many ints as texts");
    for (let i = 0; i < ints.length; i++) {
        const n = parseInt(ints[i]);
        if (n != intWants[i]) console.log("parseInt", ints[i], n, intWants[i]);
        assert(n == intWants[i], "parseInt");
    }

    assert(parseInt("12", 10) == 12 && parseInt(" -12abc", 10) == -12 && parseInt("0x1f", 10) == 0, "radix 10");
    assert(parseInt("1f", 16) == 31 && parseInt("101", 2) == 5 && parseInt("z", 36) == 35 && parseInt("10", 1) == 0, "other radixes");

    let sum = 0;
    for (let i = -5000; i < 5000; i++) sum += parseInt("" + i * 37) == i * 37 ? 1 : 0;
    assert(sum == 10000, "every int written is read back");

    console.log("ALL DONE");
}
