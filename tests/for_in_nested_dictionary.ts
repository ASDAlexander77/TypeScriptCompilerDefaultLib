// `for...in` of a dictionary read from a dictionary (#1699)

const graph: { [node: string]: { [to: string]: number } } = { a: { b: 1, c: 2 }, b: {} };

function costs(node: string) {
    let text = "";
    for (const to in graph[node]) text += to + graph[node]![to] + ";";
    return text;
}

assert(costs("a") == "b1;c2;", "its keys");
assert(costs("b") == "" && costs("missing") == "", "none");
let seen = "";
outer: for (const to in graph["a"]) {
    for (const other in graph["a"]) {
        if (other == "c") continue outer;
        seen += to + other;
    }
}

assert(seen == "bbcb", "labels");
print("ALL DONE");
