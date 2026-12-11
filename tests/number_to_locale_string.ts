// `toLocaleString()` was missing on numbers ("Can't resolve property 'toLocaleString' of type s32", GitHub
// #1203). The locale and its options are taken, as JavaScript takes them, but not applied: there is no locale
// data, so it is the text toString gives, as for arrays.
function main() {
    assert((12).toLocaleString() == "12", "an integer literal");
    const n: number = 1234.5;
    assert(n.toLocaleString() == "1234.5", "a number");
    assert(n.toLocaleString("en-US") == "1234.5", "with a locale");
    assert(n.toLocaleString("en-US", { maximumFractionDigits: 2 }) == "1234.5", "with options");
    assert(n.toLocaleString(["de-DE", "en-US"]) == "1234.5", "with locales");
    const negative: number = -3;
    assert(negative.toLocaleString() == "-3", "a negative number");
    assert(new Number(7).toLocaleString() == "7", "a Number object");
    console.log("ALL DONE");
}
