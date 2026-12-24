// not own: an element is given on while the text grows (json_node_own.ts)
// JsNode.parse gives a JSON text as a union that `typeof` and Array.isArray tell apart; what is refused, as Node
const expected: string[] = [
    "number 1",
    "number -2500",
    "number 0.1",
    "number 123456789012345680",
    "yes",
    "no",
    "null",
    "string 0 ",
    "string 5 a\nA\"b",
    "array 0",
    "array 0",
    "object {}",
    "object {}",
    "array 6 (number 1) (number 2.5) (string 1 x) (yes) (no) (null)",
    "array 3 (array 0) (array 1 (array 1 (number 1))) (array 2 (number 2) (array 0))",
    "array 3 (number 1) (number 2) (number 3)",
    "array 2 (object {}) (object {\"a\":[1]})",
    "object {\"a\":1,\"b\":[true,null],\"c\":{\"d\":\"e\"}}",
    "object {\"a\":2}",
    "object {\"k k\":\"v\",\"\":0}",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
    "refused",
];

let at = 0;
function show(text: string) {
    if (text != expected[at]) {
        console.log(`${text}\n  expected ${expected[at]}`);
        assert(false, "as Node");
    }

    at++;
}

// a node's type and what is in it
function tell(n: JsNode): string {
    if (n === null) return "null";
    if (typeof n == "number") return "number " + n;
    if (typeof n == "string") return "string " + n.length + " " + n;
    if (typeof n == "boolean") return n ? "yes" : "no";
    if (Array.isArray(n)) {
        let text = "array " + n.length;
        for (const element of n) {
            text += " (" + tell(element) + ")";
        }

        return text;
    }

    return "object " + JSON.stringify(n);
}

function read(text: string) {
    try {
        show(tell(JsNode.parse(text)));
    } catch (e: SyntaxError) {
        show("refused");
    }
}

for (const text of ["1", " -2.5e3 ", "0.1", "123456789012345678", "true", "false", "null", "\"\"", "\"a\\n\\u0041\\\"b\"",
    "[]", "[ ]", "{}", "{ }", "[1, 2.5, \"x\", true, false, null]", "[[], [[1]], [ 2 , [ ] ] ]", "[1,2,3]", "[{}, {\"a\": [1]}]",
    "{\"a\": 1, \"b\": [true, null], \"c\": {\"d\": \"e\"}}", "{\"a\":1,\"a\":2}", "{ \"k k\" : \"v\" , \"\" : 0 }",
    "", " ", "[1,]", "[,1]", "[1 2]", "[", "{", "{\"a\"}", "{\"a\":}", "{\"a\":1,}", "{a:1}", "[1] 2", "tru", "nul", "01", "-", "1.", "\"a", "\"\\x\"", "]"]) {
    read(text);
}

assert(at == expected.length, "every case");
console.log("ALL DONE");
