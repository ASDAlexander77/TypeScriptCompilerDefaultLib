// not own: reads the `any` JSON.parse gives by key
// JSON.parse makes the values it returns at once: numbers, escapes, repeated keys, what is refused, as Node; and a
// replacer function is given NaN and -0 as they are (#191, #192)
const expected: string[] = [
    "{\"a\":1,\"c\":[1,\"nan\",\"neg\"],\"d\":{\"e\":null}}",
    ",a,b,c,0,1,2,d,e",
    "1",
    "0",
    "0",
    "12",
    "-7",
    "123456789012345",
    "1234567890123456",
    "12345678901234567000",
    "-999999999999999",
    "0.1",
    "1500",
    "0.01",
    "200",
    "null",
    "123.456",
    "0.30000000000000004",
    "5e-324",
    "\"\"",
    "\"abc\"",
    "\"a\\nb\"",
    "\"\\n\"",
    "\"abc\\\"\"",
    "\"Aé日😀\"",
    "\"/\\b\\f\\r\\t\\\\\"",
    "\"héllo 日本\"",
    "true",
    "false",
    "null",
    "[]",
    "{}",
    "{\"a\":[1,{\"b\":null}],\"c\":\"d\"}",
    "[[],[[]],{\"x\":{}}]",
    "{\"k\":3,\"m\":2}",
    "{\"\":1,\"a b\":2}",
    "[1,\"a\",true,null,1.5]",
    "-Infinity",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "SyntaxError",
    "1b20-1.25",
    "TypeError",
    "[1]",
];

let at = 0;
function show(name: string, text: string) {
    if (text != expected[at]) {
        console.log(`${name}: ${text}\n  expected ${expected[at]}`);
        assert(false, "as Node");
    }

    at++;
}

function anys() {
    const seen: string[] = [];
    show("replacer", JSON.stringify({ a: 1, b: "x", c: [1, NaN, -0], d: { e: Infinity } }, (k: string, v: any) => { seen.push(k); if (k == "b") return undefined; if (typeof v == "number" && isNaN(v)) return "nan"; if (typeof v == "number" && 1 / v < 0) return "neg"; return v; }));
    show("replacer saw", seen.join(","));
    const texts = ["1", "-0", "0", "12", "-7", "123456789012345", "1234567890123456", "12345678901234567890", "-999999999999999", "0.1", "1.5e3", "1E-2", "2e+2", "1e400", "123.456", "0.30000000000000004", "5e-324",
        "\"\"", "\"abc\"", "\"a\\nb\"", "\"\\n\"", "\"abc\\\"\"", "\"\\u0041\\u00e9\\u65e5\\ud83d\\ude00\"", "\"\\/\\b\\f\\r\\t\\\\\"", "\"héllo 日本\"", "true", "false", "null", " [ ] ", "{}", " { \"a\" : [ 1 , { \"b\" : null } ] , \"c\" : \"d\" } ", "[[],[[]],{\"x\":{}}]", "{\"k\":1,\"m\":2,\"k\":3}", "{\"\":1,\"a b\":2}", "[1,\"a\",true,null,1.5]"];
    for (const t of texts) { const v = JSON.parse(t); show("parse " + t, JSON.stringify(v)); }
    show("parse -0", "" + (1 / JSON.parse("-0")));
    const bad = ["", " ", "[", "[1", "[1,", "[1,]", "[,1]", "{", "{\"a\"", "{\"a\":", "{\"a\":1", "{\"a\":1,}", "{a:1}", "{\"a\" 1}", "01", "-", "1.", ".5", "1e", "1e+", "+1", "NaN", "Infinity", "-Infinity", "nul", "tru", "truex", "\"", "\"a", "\"\\x\"", "\"\\u12\"", "\"a\nb\"", "[1] 2", "]", "}", "'a'", "[1 2]", "// c\n1"];
    for (const t of bad) { let r = "accepted"; try { JSON.parse(t); } catch (e) { r = e instanceof SyntaxError ? "SyntaxError" : "other"; } show("bad " + t, r); }
    const o = JSON.parse("{\"list\":[{\"id\":1,\"tags\":[\"a\",\"b\"]},{\"id\":2,\"tags\":[]}],\"n\":-1.25}");
    show("read", "" + o.list[0].id + o.list[0].tags[1] + o.list.length + o.list[1].tags.length + o.n);
    let circular = "no"; const c: any[] = []; c.push(c); try { JSON.stringify(c); } catch (e) { circular = e instanceof TypeError ? "TypeError" : "other"; } show("circular", circular);
    show("after circular", JSON.stringify([1]));
}

anys();
assert(at == expected.length, "every case");
console.log("ALL DONE");
