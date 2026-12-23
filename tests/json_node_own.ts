// JsNode.parse in every memory model: read by typeof and Array.isArray, and written again, as Node
const expected: string[] = [
    "number 0 1",
    "number 0 -2500",
    "number 0 0.1",
    "number 0 123456789012345680",
    "boolean 0 true",
    "boolean 0 false",
    "null 0 null",
    "string 0 \"\"",
    "string 0 \"a\\nA\\\"b\"",
    "array 0 []",
    "array 0 []",
    "object 0 {}",
    "object 0 {}",
    "array 3.5 [1,2.5,\"x\",true,false,null]",
    "array 0 [[],[[1]],[2,[]]]",
    "array 6 [1,2,3]",
    "array 0 [{},{\"a\":[1]}]",
    "object 0 {\"a\":1,\"b\":[true,null],\"c\":{\"d\":\"e\"}}",
    "object 0 {\"a\":2}",
    "object 0 {\"k k\":\"v\",\"\":0}",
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

function kind(n: JsNode): string {
    if (n === null) return "null";
    if (typeof n == "number") return "number";
    if (typeof n == "string") return "string";
    if (typeof n == "boolean") return "boolean";
    return Array.isArray(n) ? "array" : "object";
}

function numbers(n: JsNode): number {
    let total: number = 0;
    if (Array.isArray(n)) {
        for (const element of n) {
            if (typeof element == "number") {
                total += element;
            }
        }
    }

    return total;
}

function read(text: string) {
    try {
        const n = JsNode.parse(text);
        show(kind(n) + " " + numbers(n) + " " + JSON.stringify(n));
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
