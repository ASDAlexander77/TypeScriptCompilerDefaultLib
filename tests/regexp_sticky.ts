// The "y" flag: a match starts at lastIndex or there is none (TypeScriptCompiler#2127)
const re = /\d/y;
assert(!re.test("a1") && re.lastIndex == 0, "nothing at the start");
re.lastIndex = 1;
assert(re.test("a1") && re.lastIndex == 2, "a match at lastIndex");
assert(!re.test("a1") && re.lastIndex == 0, "past the end");

const word = /[a-z]+/y;
const first = word.exec("ab cd");
assert(first != null && first[0] == "ab" && word.lastIndex == 2, "exec at the start");
assert(word.exec("ab cd") == null && word.lastIndex == 0, "exec does not skip the space");
word.lastIndex = 3;
const second = word.exec("ab cd");
assert(second != null && second[0] == "cd" && word.lastIndex == 5, "exec at lastIndex");

assert("a1".search(/\d/y) == -1 && "1a".search(/\d/y) == 0, "search");
assert("a1".replace(/\d/y, "x") == "a1" && "1a".replace(/\d/y, "x") == "xa", "replace");
const at = /\d/y;
at.lastIndex = 1;
assert("11".replace(at, "x") == "1x" && at.lastIndex == 2, "replace at lastIndex");

// neither global nor sticky: lastIndex says nothing
const plain = /b/;
plain.lastIndex = 5;
assert(plain.exec("abc") != null && plain.lastIndex == 5, "a plain pattern");
console.log("ALL DONE");
