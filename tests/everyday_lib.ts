// Library parts everyday programs use: TypeScriptCompiler#1630, #1631, #1634-#1636, #1643, #1644
function main() {
    // a match looks at the text before it
    assert([..."the fox".matchAll(/\b\w/g)].length == 2 && "aaa".match(/^a/g)!.length == 1, "matches in order");
    assert("the fox".split(/\b/).join("|") == "the| |fox", "split at word ends");
    const word = /\bo\w/g;
    assert(word.test("foo of") && word.lastIndex == 6, "test");

    // replace with a function
    assert("the fox".replace(/\b(\w)/g, (m, c) => c.toUpperCase()) == "The Fox", "groups");
    assert("ab".replace(/a/, m => m + m) == "aab" && "a-b-c".replace("-", m => m + m) == "a--b-c", "first only");
    assert("a-b-c".replaceAll("-", () => "+") == "a+b+c" && "abc".replace(/x/g, () => "!") == "abc", "all, none");
    assert("aXbX".replace(/X/g, (m, at) => `${at}`) == "a1b3" && "aaa".replace(/a*?/g, () => "-") == "-a-a-a-", "place, empty");

    // an array of small integers adds up to a number
    const bytes = new Uint8Array([2, 255]);
    assert(bytes.reduce((a, c) => a + c) == 257 && bytes.reduceRight((a, c) => a - c) == 253, "reduce");
    assert(new Int32Array([2147483647, 1]).reduce((a, c) => a + c) == 2147483648, "reduce of s32");
    assert(new BigInt64Array([9007199254740992n, 1n]).reduce((a, c) => a + c) == 9007199254740993n, "reduce of s64");
    console.log("ALL DONE");
}

main();
