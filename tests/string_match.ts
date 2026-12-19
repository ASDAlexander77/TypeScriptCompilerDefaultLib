const paragraph = 'The quick brown fox jumps over the lazy dog. It barked.';
const regex = /[A-Z]/g;
// match gives string[] | null: null when a pattern without the g flag does not match
const found = paragraph.match(regex);

assert(found != null);
if (found != null) {
    assert(found.length == 2);
    assert(<string>found == "T,I");

    console.log(found);
    // Expected output: Array ["T", "I"]
}

assert(paragraph.match(/[0-9]/) == null, "no match is null");

// with the g flag no match is null too, as in JavaScript (TypeScriptCompiler#1955)
const none = paragraph.match(/[0-9]/g);
assert(none === null, "no global match is null");
assert(("abc".match(/\d/g) || ["none"]).join() == "none", "|| [] of no global match");
assert((paragraph.match(/[0-9]/g) ?? []).length == 0, "?? [] of no global match");

console.log("ALL DONE");
