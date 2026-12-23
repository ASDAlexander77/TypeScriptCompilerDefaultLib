// JSON.stringify writes its text as it walks the value: numbers, escapes, shapes, indentation and key lists, as Node
// writes them (#191)
const expected: string[] = [
    "[0,0,1,-1,9,10,99,100,101,12345,-12345,99999999,100000000,123456789,999999999,-999999999,1000000000,-1000000000,1000000001,2147483647,-2147483648,4294967296,1000000000000000,9007199254740991,100000000000000000000,1e+21,1e-7,0.1,-0.5,1.5,123.456,0.3333333333333333,1e+300,5e-324,null,null,null]",
    "0",
    "0",
    "1",
    "-1",
    "9",
    "10",
    "99",
    "100",
    "101",
    "12345",
    "-12345",
    "99999999",
    "100000000",
    "123456789",
    "999999999",
    "-999999999",
    "1000000000",
    "-1000000000",
    "1000000001",
    "2147483647",
    "-2147483648",
    "4294967296",
    "1000000000000000",
    "9007199254740991",
    "100000000000000000000",
    "1e+21",
    "1e-7",
    "0.1",
    "-0.5",
    "1.5",
    "123.456",
    "0.3333333333333333",
    "1e+300",
    "5e-324",
    "null",
    "null",
    "null",
    "[\"\",\"a\",\"\\\"\",\"\\\\\",\"\\\"\\\\\\\"\",\"a\\\"b\",\"tab\\tnl\\ncr\\rbs\\bff\\f\",\"\\u0001x\\u001fy\u007f\",\"héllo\",\"日本語\",\"😀\",\"/\",\"</script>\",\"end\\n\",\"\\nstart\",\"long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long \",\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\"]",
    "\"\"",
    "\"a\"",
    "\"\\\"\"",
    "\"\\\\\"",
    "\"\\\"\\\\\\\"\"",
    "\"a\\\"b\"",
    "\"tab\\tnl\\ncr\\rbs\\bff\\f\"",
    "\"\\u0001x\\u001fy\u007f\"",
    "\"héllo\"",
    "\"日本語\"",
    "\"😀\"",
    "\"/\"",
    "\"</script>\"",
    "\"end\\n\"",
    "\"\\nstart\"",
    "\"long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long long \"",
    "\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\\\"\"",
    "[]{}",
    "[[1],[],[2,3]]",
    "{\"a\":1,\"b c\":\"x\",\"q\\\"q\":true,\"n\":null,\"l\":[1,2],\"o\":{\"p\":{\"q\":{}}}}",
    "{\"x\":1,\"y\":2,\"name\":\"p\",\"z\":[{\"x\":3,\"y\":4,\"name\":\"p\"}]}",
    "[\"d\\\"d\",\"d\\\"d\"]{\"d\":\"d\\\"d\",\"e\":{\"x\":8,\"y\":9,\"name\":\"p\"}}",
    "[true,false]true",
    "[1,\"a\",null]",
    "{\n  \"a\": 1,\n  \"b\": [],\n  \"c\": {},\n  \"d\": [\n    1,\n    [\n      2,\n      3\n    ]\n  ],\n  \"e\": {\n    \"f\": \"x\"\n  }\n}",
    "{\n\t\"a\": [\n\t\t1,\n\t\t2\n\t],\n\t\"b\": {\n\t\t\"c\": 1\n\t}\n}",
    "[\n          1,\n          [\n                    2\n          ]\n]",
    "[1,[2]]",
    "{\"a\":1,\"b\":{\"a\":2,\"c\":3},\"c\":[{\"a\":4}]}",
    "{\n \"a\": 1.5,\n \"b\": {\n  \"a\": 0,\n  \"c\": null\n }\n}",
];

let at = 0;
function show(name: string, text: string) {
    if (text != expected[at]) {
        console.log(`${name}: ${text}\n  expected ${expected[at]}`);
        assert(false, "as Node");
    }

    at++;
}

function repeat(s: string, n: number): string { let r = ""; for (let i = 0; i < n; i++) r += s; return r; }
class P { x: number; private y: number; name: string; constructor(x: number, y: number) { this.x = x; this.y = y; this.name = "p"; } }
class Q extends P { z: P[]; constructor() { super(1, 2); this.z = [new P(3, 4)]; } }
class D { toJSON(): string { return "d\"d"; } }
class E2 { toJSON(): P { return new P(8, 9); } }
function numbers() {
    const a: number[] = [0, -0, 1, -1, 9, 10, 99, 100, 101, 12345, -12345, 99999999, 100000000, 123456789, 999999999, -999999999, 1000000000, -1000000000, 1000000001, 2147483647, -2147483648, 4294967296, 1e15, 9007199254740991, 1e20, 1e21, 1e-7, 0.1, -0.5, 1.5, 123.456, 1 / 3, 1e300, 5e-324, NaN, Infinity, -Infinity];
    show("numbers", JSON.stringify(a));
    for (let i = 0; i < a.length; i++) show("number " + i, JSON.stringify(a[i]));
}
function strings() {
    const a = ["", "a", "\"", "\\", "\"\\\"", "a\"b", "tab\tnl\ncr\rbs\bff\f", "\u0001x\u001fy\u007f", "héllo", "日本語", "😀", "/", "</script>", "end\n", "\nstart", repeat("long ", 60), repeat("\"", 200)];
    show("strings", JSON.stringify(a));
    for (const s of a) show("string", JSON.stringify(s));
}
function shapes() {
    const none: number[] = [];
    show("empty", JSON.stringify(none) + JSON.stringify({}));
    show("nested", JSON.stringify([[1], [], [2, 3]]));
    show("object", JSON.stringify({ a: 1, "b c": "x", "q\"q": true, n: null, u: undefined, l: [1, 2], o: { p: { q: {} } } }));
    show("class", JSON.stringify(new Q()));
    show("tojson", JSON.stringify([new D(), new D()]) + JSON.stringify({ d: new D(), e: new E2() }));
    show("booleans", JSON.stringify([true, false]) + JSON.stringify(true));
    const m: (number | string | null)[] = [1, "a", null]; show("mixed", JSON.stringify(m));
    show("space 2", JSON.stringify({ a: 1, b: none, c: {}, d: [1, [2, 3]], e: { f: "x" } }, null, 2));
    show("space tab", JSON.stringify({ a: [1, 2], b: { c: 1 } }, null, "\t"));
    show("space 99", JSON.stringify([1, [2]], null, 99));
    show("space 0", JSON.stringify([1, [2]], null, 0));
    show("keys", JSON.stringify({ a: 1, b: { a: 2, c: 3 }, c: [{ a: 4, d: 5 }], z: 0 }, ["a", "b", "c"]));
    show("keys space", JSON.stringify({ a: 1.5, b: { a: -0, c: NaN } }, ["a", "b", "c"], 1));
}

numbers();
strings();
shapes();
assert(at == expected.length, "every case");
console.log("ALL DONE");
