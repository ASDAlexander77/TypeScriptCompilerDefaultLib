// toLowerCase and toUpperCase with Unicode's special casing (TypeScriptCompiler#2046): "İ" lower is "i" and a combining
// dot above, the Latin digraphs have a capital, a titlecase and a small form, and a capital sigma ending a word is the
// final "ς". (Strings are UTF-8: "i̇" is 3 bytes long.)
function main() {
    const dotted = "İ".toLowerCase();
    assert(dotted == "i\u0307" && dotted.codePointAt(0) == 105, "İ lower");
    assert("Hello İstanbul".toLowerCase() == "hello i\u0307stanbul", "in a word");
    assert("ǅ".toLowerCase() == "ǆ" && "Ǆ".toLowerCase() == "ǆ" && "ǅ".toUpperCase() == "Ǆ" && "ǆ".toUpperCase() == "Ǆ", "dž");
    assert("ǈ".toLowerCase() == "ǉ" && "ǋ".toUpperCase() == "Ǌ" && "ǲ".toLowerCase() == "ǳ" && "ǳ".toUpperCase() == "Ǳ", "lj nj dz");
    assert("ΑΣ".toLowerCase() == "ας", "final sigma");
    assert("ΟΔΟΣ ΟΔΟΣ.".toLowerCase() == "οδος οδος.", "before a space and a dot");
    assert("ΑΣΑ".toLowerCase() == "ασα", "inside a word");
    assert("Σ".toLowerCase() == "σ" && " Σ ".toLowerCase() == " σ ", "alone");
    assert("ς".toUpperCase() == "Σ", "upper of the final sigma");
    print("ALL DONE");
}
