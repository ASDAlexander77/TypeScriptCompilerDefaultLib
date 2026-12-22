// __replaceWithGroups: a group that took no part in the match is undefined (TypeScriptCompiler#2372); __replaceWith's is ""
assert("ab".__replaceWithGroups(/(a)|(b)/g, false, (m: string, ...g: (string | undefined)[]) => {
    const [first, second] = [g[0], g[1]];
    return "[" + (first === undefined ? "-" : first) + (second === undefined ? "-" : second) + g[2] + "]";
}) == "[a-0][-b1]");
assert("xay".__replaceWithGroups(/a(b)?/, false, (m: string, ...g: (string | undefined)[]) => m + g.length + (g[0] === undefined ? "u" : "t")) == "xa3uy");
assert("ab".__replaceWith(/(a)|(b)/g, false, (m: string, ...g: string[]) => "[" + g[0] + "|" + g[1] + "]") == "[a|][|b]");

let refused = "";
try {
    "aa".__replaceWithGroups(/a/, true, (m: string, ...g: (string | undefined)[]) => "b");
} catch (e: TypeError) {
    refused = e.message;
}
assert(refused == "replaceAll must be called with a global RegExp");

// Disposable (TypeScriptCompiler#2386)
let closed = "";
class Resource implements Disposable {
    constructor(private name: string) { }
    [Symbol.dispose](): void { closed += this.name; }
}
function close(d: Disposable) {
    d[Symbol.dispose]();
}
function main() {
    const a = new Resource("a");
    close(a);
    using b = new Resource("b");
    using c = new Resource("c");
}
main();
assert(closed == "acb");
print("ALL DONE");
