// RegExp.toString, BigInt.asIntN and asUintN, the options of Date.toLocaleDateString, console.group
// (TypeScriptCompiler#2140, #2148, #2149, #2152)
function main() {
    assert(/x+/gi.toString() == "/x+/gi", "RegExp.toString");
    assert(/a/.toString() == "/a/", "RegExp.toString with no flags");

    assert(BigInt.asIntN(8, 255n) == -1n, "asIntN");
    assert(BigInt.asIntN(8, 127n) == 127n, "asIntN in range");
    assert(BigInt.asUintN(8, 257n) == 1n, "asUintN");
    assert(BigInt.asUintN(8, -1n) == 255n, "asUintN of a negative");

    const d = new Date(2024, 11, 5);
    assert(d.toLocaleDateString("en-US") == "12/5/2024", "en-US");
    assert(d.toLocaleDateString("en-GB") == "05/12/2024", "en-GB");
    assert(d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) == "Dec 5, 2024", "short month");
    assert(d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })
        == "Thursday, December 5, 2024", "with the weekday");

    console.info("info");
    console.debug("debug");
    console.group("group");
    console.log("inside");
    console.groupEnd();
    console.log("ALL DONE");
}
