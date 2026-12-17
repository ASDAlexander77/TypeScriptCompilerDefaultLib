// encodeURIComponent, encodeURI and their decoders (TypeScriptCompiler#1671), each result as Node gives it
function malformed(text: string): boolean {
    try {
        decodeURIComponent(text);
    } catch (e) {
        return e instanceof URIError && (e as URIError).message == "URI malformed";
    }

    return false;
}

function main() {
    assert(encodeURIComponent("a b&c=d/e?") == "a%20b%26c%3Dd%2Fe%3F");
    assert(encodeURIComponent("AZaz09-_.!~*'()") == "AZaz09-_.!~*'()" && encodeURIComponent("") == "");
    assert(encodeURIComponent("é€") == "%C3%A9%E2%82%AC");
    assert(encodeURI("http://x.y/a b?q=1&r=[2]#z") == "http://x.y/a%20b?q=1&r=%5B2%5D#z");
    assert(decodeURIComponent("a%20b%26c%3dd") == "a b&c=d" && decodeURIComponent("%C3%A9%E2%82%AC") == "é€");
    assert(decodeURI("a%20b%26c%2F%5B") == "a b%26c%2F[" && decodeURIComponent("plain") == "plain");
    assert(malformed("%") && malformed("%4") && malformed("%zz") && malformed("%C3") && malformed("%C3%41") && malformed("%FF"));
    assert(malformed("%C0%80") && malformed("%ED%A0%80") && !malformed("%F0%9F%98%80"));
    const text = "k=v & ü/%";
    assert(decodeURIComponent(encodeURIComponent(text)) == text);
    print("ALL DONE");
}

main();
