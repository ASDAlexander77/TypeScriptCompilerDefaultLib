// btoa, atob (TypeScriptCompiler#2219); PropertyDescriptor names a type (TypeScriptCompiler#2220)
function fails(text: string, encode: boolean): string {
    try {
        return encode ? btoa(text) : atob(text);
    } catch (e: Error) {
        return e.name;
    }
}

function describe(d: PropertyDescriptor): string {
    return d.writable ? "writable" : "read only";
}

function main() {
    const texts = ["", "h", "he", "hel", "hello", "Many hands make light work.", "é ÿ ¡", "a\nb\t~"];
    const encoded = ["", "aA==", "aGU=", "aGVs", "aGVsbG8=", "TWFueSBoYW5kcyBtYWtlIGxpZ2h0IHdvcmsu", "6SD/IKE=", "YQpiCX4="];
    for (let i = 0; i < texts.length; i++) {
        assert(btoa(texts[i]) == encoded[i], "btoa of " + texts[i]);
        assert(atob(encoded[i]) == texts[i], "atob of " + encoded[i]);
        assert(atob(btoa(texts[i])).length == texts[i].length, "length of " + texts[i]);
    }

    assert(atob("aGk=") == "hi");
    assert(atob("aGk") == "hi", "no padding");
    assert(atob(" aG\nk= ") == "hi", "spaces");
    assert(atob("++//").length > 0, "+ and /");
    assert(fails("日", true) == "InvalidCharacterError", "a character above U+00FF");
    assert(fails("Ā", true) == "InvalidCharacterError", "U+0100");
    for (const wrong of ["a", "aGk*", "aGk==", "a=Gk", "====", "aGVsbG8=="]) {
        assert(fails(wrong, false) == "InvalidCharacterError", "atob of " + wrong);
    }

    assert(describe({ value: 1, writable: true }) == "writable");
    assert(describe({ value: "x" }) == "read only");
    console.log("ALL DONE");
}
