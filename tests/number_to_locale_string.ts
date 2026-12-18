// `toLocaleString()` was missing on numbers ("Can't resolve property 'toLocaleString' of type s32", GitHub
// #1203). There is no locale data: every locale is written as en-US is, grouped by 3 with "," (TypeScriptCompiler#1831),
// so a German one is not ("1.234,5" in Node).
function main() {
    assert((12).toLocaleString() == "12", "an integer literal");
    const n: number = 1234.5;
    assert(n.toLocaleString() == "1,234.5", "a number");
    assert(n.toLocaleString("en-US") == "1,234.5", "with a locale");
    assert(n.toLocaleString("en-US", { maximumFractionDigits: 2 }) == "1,234.5", "with options");
    assert(n.toLocaleString(["de-DE", "en-US"]) == "1,234.5", "with locales");
    const negative: number = -3;
    assert(negative.toLocaleString() == "-3", "a negative number");
    assert(new Number(7).toLocaleString() == "7", "a Number object");
    console.log("ALL DONE");
}
