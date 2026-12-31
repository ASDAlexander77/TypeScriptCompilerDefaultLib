// not own: values read as `any` by key, and objects that hold themselves
// JSON.stringify of values of every kind: each line is what Node gives. A dictionary with the key "0" is an object, and
// what a toJSON() gives is not asked for its own toJSON().
const lines: string[] = [];
class N { constructor(public v: number, public next: N | null) {} }
class S1 { constructor(public x: number) {} toJSON() { return { x: this.x, s: 1 }; } }
class Self { x = 1; toJSON() { return this; } }
interface I1 { a: number } interface L { v: number; next: L | null }
class A1 implements I1 { constructor(public a: number, public b: string) {} }
function t(n: string, f: () => string) { let r = ""; try { r = f(); } catch (e: Error) { r = e.name + ": " + e.message.split("\n")[0]; } lines.push(n + " " + (r.length > 60 ? r.length + " " + r.substring(0, 60) : r)); }
function chain(n: number) { let r: N | null = null; for (let i = 0; i < n; i++) r = new N(i, r); return r!; }
t("3", () => JSON.stringify(chain(3))); t("30", () => JSON.stringify(chain(30))); t("300", () => JSON.stringify(chain(300)));
t("self", () => { const c = new N(1, null); c.next = c; return JSON.stringify(c); });
t("cycle", () => { const c = chain(40); let l = c; while (l.next != null) l = l.next; l.next = c; return JSON.stringify(c); });
t("same twice", () => { const c = new N(1, null); return JSON.stringify([c, c, new N(2, c), c]); });
t("deep same twice", () => { const c = new N(1, null); let d: N = new N(5, c); for (let i = 0; i < 12; i++) d = new N(i, d); return JSON.stringify([d, d]); });
t("toJSON", () => JSON.stringify([new S1(1), new S1(2)])); 
t("iface", () => { const a: I1[] = [new A1(1, "x"), { a: 2 }]; return JSON.stringify(a); });
t("iface cycle", () => { const l: L = { v: 1, next: null }; l.next = l; return JSON.stringify(l); });
t("iface chain", () => { let l: L = { v: 0, next: null }; for (let i = 1; i < 20; i++) l = { v: i, next: l }; return JSON.stringify(l); });
t("after throw", () => JSON.stringify(chain(12)));
t("spaced", () => JSON.stringify(chain(3), null, 2)); t("arr", () => JSON.stringify([1, 2.5, -0, NaN, 1e21, 123456789012]));
t("esc", () => JSON.stringify("a\"b\\c\n\u0001é")); t("empty", () => JSON.stringify({ a: [], b: {}, c: "" }));
t("self tojson", () => JSON.stringify(new Self()));
t("dict0", () => { const m: Record<string, number> = {}; m["0"] = 1; m["1"] = 2; return JSON.stringify(m); });
t("dict order", () => { const m: Record<string, number> = {}; m["b"] = 1; m["9"] = 2; m["3"] = 4; for (let i = 0; i < 12; i++) m["k" + i] = i; delete m["k3"]; m["1"] = 7; return JSON.stringify(m); });
t("dict undefined", () => { const m: Record<string, string | undefined> = {}; m["a"] = undefined; m["b"] = "x"; return JSON.stringify(m); });
t("dict null", () => { const m: Record<string, string | null> = {}; m["a"] = null; m["b"] = "x"; return JSON.stringify(m); });
t("dict nested", () => { const m: Record<string, Record<string, number[]>> = {}; m["a"] = { q: [1, 2] }; m["b"] = {}; return JSON.stringify(m); });
t("dict functions", () => { const m: Record<string, () => void> = {}; m["a"] = () => { }; return JSON.stringify(m); });
t("dict any", () => { const m: Record<string, any> = {}; m["a"] = 1; m["b"] = "s"; m["c"] = [1, "2", null]; m["d"] = undefined; m["f"] = () => 1; return JSON.stringify(m); });
t("dict any cycle", () => { const m: Record<string, any> = {}; m["a"] = m; return JSON.stringify(m); });
t("dict classes", () => { const m: Record<string, S1> = {}; m["a"] = new S1(3); return JSON.stringify(m, null, 1); });
t("parsed", () => JSON.stringify(JSON.parse('{"a":[1,{"b":null}],"0":true,"c":{}}')));
t("any self tojson", () => { const a: any = new Self(); return JSON.stringify(a); });
t("any in array tojson", () => { const a: any[] = [new Self(), new S1(4), new Date(0)]; return JSON.stringify(a); });
t("literal self tojson", () => { const o = { x: 1, toJSON() { return { x: 2, toJSON() { return 5; } }; } }; return JSON.stringify(o); });
class Inner { v = 1; toJSON() { return "never"; } } class Outer { toJSON() { return new Inner(); } }
t("class gives class", () => JSON.stringify([new Outer(), new Outer()]));
class Holder { toJSON() { return [new Inner()]; } } t("gives array", () => JSON.stringify({ h: new Holder() }));
t("reenter", () => { class R { toJSON() { return JSON.stringify([1, 2]) + JSON.stringify("q"); } } return JSON.stringify([new R(), new R()]); });
let thrown = 0; class Bad { toJSON(): string { throw new Error("bad"); } }
t("throws", () => { for (let i = 0; i < 3; i++) { try { JSON.stringify([1, new Bad()]); } catch (e) { thrown++; } } return thrown + JSON.stringify([1]); });
t("long", () => { const s = JSON.stringify("x".repeat(20000)); return s.length + JSON.stringify([s.length]); });
for (const n of [0, 5, 10, 99, 100, 101, 999, 1000, 12345, 99999999, 100000000, 999999999, 1000000000, -7, -10, -999999999]) t("n", () => JSON.stringify(n));
const expected = [
    "3 {\"v\":2,\"next\":{\"v\":1,\"next\":{\"v\":0,\"next\":null}}}",
    "30 474 {\"v\":29,\"next\":{\"v\":28,\"next\":{\"v\":27,\"next\":{\"v\":26,\"next\":",
    "300 4994 {\"v\":299,\"next\":{\"v\":298,\"next\":{\"v\":297,\"next\":{\"v\":296,\"ne",
    "self TypeError: Converting circular structure to JSON",
    "cycle TypeError: Converting circular structure to JSON",
    "same twice 96 [{\"v\":1,\"next\":null},{\"v\":1,\"next\":null},{\"v\":2,\"next\":{\"v\":",
    "deep same twice 435 [{\"v\":11,\"next\":{\"v\":10,\"next\":{\"v\":9,\"next\":{\"v\":8,\"next\":{",
    "toJSON [{\"x\":1,\"s\":1},{\"x\":2,\"s\":1}]",
    "iface [{\"a\":1,\"b\":\"x\"},{\"a\":2}]",
    "iface cycle TypeError: Converting circular structure to JSON",
    "iface chain 314 {\"v\":19,\"next\":{\"v\":18,\"next\":{\"v\":17,\"next\":{\"v\":16,\"next\":",
    "after throw 186 {\"v\":11,\"next\":{\"v\":10,\"next\":{\"v\":9,\"next\":{\"v\":8,\"next\":{\"",
    "spaced 94 {",
    "  \"v\": 2,",
    "  \"next\": {",
    "    \"v\": 1,",
    "    \"next\": {",
    "      \"v\":",
    "arr [1,2.5,0,null,1e+21,123456789012]",
    "esc \"a\\\"b\\\\c\\n\\u0001é\"",
    "empty {\"a\":[],\"b\":{},\"c\":\"\"}",
    "self tojson {\"x\":1}",
    "dict0 {\"0\":1,\"1\":2}",
    "dict order 106 {\"1\":7,\"3\":4,\"9\":2,\"b\":1,\"k0\":0,\"k1\":1,\"k2\":2,\"k4\":4,\"k5\":5,",
    "dict undefined {\"b\":\"x\"}",
    "dict null {\"a\":null,\"b\":\"x\"}",
    "dict nested {\"a\":{\"q\":[1,2]},\"b\":{}}",
    "dict functions {}",
    "dict any {\"a\":1,\"b\":\"s\",\"c\":[1,\"2\",null]}",
    "dict any cycle TypeError: Converting circular structure to JSON",
    "dict classes {",
    " \"a\": {",
    "  \"x\": 3,",
    "  \"s\": 1",
    " }",
    "}",
    "parsed {\"0\":true,\"a\":[1,{\"b\":null}],\"c\":{}}",
    "any self tojson {\"x\":1}",
    "any in array tojson [{\"x\":1},{\"x\":4,\"s\":1},\"1970-01-01T00:00:00.000Z\"]",
    "literal self tojson {\"x\":2}",
    "class gives class [{\"v\":1},{\"v\":1}]",
    "gives array {\"h\":[\"never\"]}",
    "reenter [\"[1,2]\\\"q\\\"\",\"[1,2]\\\"q\\\"\"]",
    "throws 3[1]",
    "long 20002[20002]",
    "n 0",
    "n 5",
    "n 10",
    "n 99",
    "n 100",
    "n 101",
    "n 999",
    "n 1000",
    "n 12345",
    "n 99999999",
    "n 100000000",
    "n 999999999",
    "n 1000000000",
    "n -7",
    "n -10",
    "n -999999999",
];
const got = lines.join("\n").split("\n");
for (let i = 0; i < expected.length; i++) {
    if (got[i] !== expected[i]) print("line", i, "is", got[i], "not", expected[i]);
    assert(got[i] === expected[i], "as Node");
}

assert(got.length == expected.length, "all lines");
print("ALL DONE");
