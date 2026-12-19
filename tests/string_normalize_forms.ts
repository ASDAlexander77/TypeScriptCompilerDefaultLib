// String.prototype.normalize (TypeScriptCompiler#1979): NFC composes, NFD decomposes, NFKC/NFKD fold compatibility
// characters; combining marks go in canonical order; Hangul by formula; an unknown form is a RangeError.
function main() {
    const d = "e\u0301";
    assert(d.normalize() === "\u00e9" && d.normalize("NFC") === "\u00e9", "NFC composes");
    assert("\u00e9".normalize("NFD") === d, "NFD decomposes");
    assert("\ufb01".normalize("NFKC") === "fi" && "\ufb01".normalize("NFC") === "\ufb01", "compatibility only for NFK*");
    assert("\u2460".normalize("NFKD") === "1", "circled one");
    assert("\u1e9b\u0323".normalize("NFKC") === "\u1e69", "long s with dots");
    assert("\u1112\u1161\u11ab".normalize("NFC") === "\ud55c" && "\ud55c".normalize("NFD") === "\u1112\u1161\u11ab", "Hangul");
    assert("a\u0323\u0302".normalize("NFC") === "\u1ead" && "a\u0302\u0323".normalize("NFC") === "\u1ead", "marks reordered");
    assert("plain".normalize("NFD") === "plain", "ASCII unchanged");
    assert(["Cafe\u0301", "Caf\u00e9"].map(s => s.normalize()).filter((v, i, a) => a.indexOf(v) === i).length == 1, "dedupe");
    let err = "";
    try { "x".normalize("bad"); } catch (e) { err = (e as Error).name; }
    assert(err == "RangeError", "bad form");
    print("ALL DONE");
}
