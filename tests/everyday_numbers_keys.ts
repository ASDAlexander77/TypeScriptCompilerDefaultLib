// parseInt reads "0x", JSON.stringify writes -0 as 0 and leaves an undefined field out, an object's integer-like keys
// come first, ascending (TypeScriptCompiler#1801, #1805, #1806)
function main() {
    assert(parseInt("0x1F") == 31 && parseInt("0XFF") == 255 && parseInt("-0x10") == -16 && parseInt(" 31 ") == 31);
    assert(parseInt("12px") == 12 && parseInt("ff", 16) == 255 && Number.parseInt("0x10") == 16);
    assert(JSON.stringify(-0) == "0" && JSON.stringify([-0, 1]) == "[0,1]");

    const withUndefined = { n: 1, u: undefined };
    assert(JSON.stringify(withUndefined) == "{\"n\":1}");

    const r: Record<string, number> = {};
    r["z"] = 1;
    r["5"] = 2;
    r["1"] = 3;
    r["4294967295"] = 4;
    r["4294967294"] = 5;
    r["01"] = 6;
    assert(Object.keys(r).join(",") == "1,5,4294967294,z,4294967295,01");

    const scores: Record<string, string> = {};
    scores["90"] = "ann";
    scores["85"] = "cy";
    assert(JSON.stringify(scores) == "{\"85\":\"cy\",\"90\":\"ann\"}");

    print("ALL DONE");
}
