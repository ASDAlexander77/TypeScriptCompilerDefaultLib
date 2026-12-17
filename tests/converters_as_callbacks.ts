// `xs.map(String)`, `.map(Number)`, `.filter(Boolean)` (TypeScriptCompiler#1690)

assert([1, 2.5].map(String).join() == "1,2.5", "String");
let sum = 0.0;
for (const n of ["1", "2.5"].map(Number)) sum += n;
assert(sum == 3.5, "Number");
assert([0, 1, 2].map(Boolean).join() == "false,true,true", "Boolean");
assert(["a", "", "b"].filter(Boolean).length == 2, "filter");
assert([0, 3].some(Boolean) && ![0, 3].every(Boolean), "some, every");
print("ALL DONE");
