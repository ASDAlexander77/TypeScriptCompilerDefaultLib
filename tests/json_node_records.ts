// not own: a value read from a record is given on
// JsNode: walking and changing the records and arrays of a parsed text, as Node
const expected: string[] = [
    "8.5",
    "a,list,deep,s,",
    "truefalsetrue",
    "{\"a\":10,\"list\":[1.5,{\"b\":2},null],\"deep\":{\"c\":[[4]]},\"s\":\"t\",\"new\":[1,\"two\"]}",
    "18.5",
    "[null,[2],\"three\"]",
];

let at = 0;
function show(text: string) {
    if (text != expected[at]) {
        console.log(`${text}\n  expected ${expected[at]}`);
        assert(false, "as Node");
    }

    at++;
}

function sum(n: JsNode): number {
    if (typeof n == "number") return n;
    if (n === null || typeof n == "string" || typeof n == "boolean") return 0;
    let total: number = 0;
    if (Array.isArray(n)) {
        for (const element of n) {
            total += sum(element);
        }

        return total;
    }

    for (const key in n) {
        total += sum(n[key]);
    }

    return total;
}

const node = JsNode.parse("{\"a\": 1, \"list\": [1.5, {\"b\": 2}, null], \"deep\": {\"c\": [[4]]}, \"s\": \"t\"}");
show("" + sum(node));
if (node !== null && typeof node == "object" && !Array.isArray(node)) {
    let keys = "";
    for (const key in node) {
        keys += key + ",";
    }

    show(keys);
    show("" + ("a" in node) + ("z" in node) + (node["z"] === undefined));
    node["a"] = 10;
    node["new"] = [1, "two"];
    show(JSON.stringify(node));
    show("" + sum(node));
}

const list = JsNode.parse("[1, [2]]");
if (Array.isArray(list)) {
    list.push("three");
    list[0] = null;
    show(JSON.stringify(list));
}

assert(at == expected.length, "every case");
console.log("ALL DONE");
