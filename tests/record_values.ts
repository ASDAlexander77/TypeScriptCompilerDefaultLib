// not own
// The values of a Record: tuples (TypeScriptCompiler#1713), Records (#1716, #1720), functions of a static one (#1717), counted
// ones (#1719)

const graph: Record<string, [string, number][]> = { A: [["B", 1], ["C", 4]], D: [] };
assert(graph.A[1][1] == 4 && graph.A[0][0] == "B" && graph.D.length == 0, "arrays of tuples");
const pairs: { [k: string]: [string, number] } = { A: ["B", 1] };
assert(pairs.A[0] == "B" && pairs.A[1] == 1, "tuples");
const mixed: Record<string, (string | number)[]> = { A: ["B", 1] };
assert(mixed.A.length == 2 && mixed.A[1] == 1, "arrays of a union");

const nested: Record<string, Record<string, number>> = { a: { z: 1 }, b: {} };
assert(nested.a.z == 1 && nested["a"].z == 1 && nested.b.z === undefined, "a Record's");
assert(nested.c?.z === undefined && nested.a?.z == 1, "?.");
assert("z" in nested.a && !("q" in nested.a), "in");
nested.a.z++;
nested.a.y = 5;
nested.a.z += 2;
assert(nested.a.z == 4 && nested.a.y == 5, "written");
delete nested.a.y;
assert(!("y" in nested.a), "deleted");
const map = new Map<string, Record<string, number>>();
map.set("a", { z: 3 });
assert(map.get("a")!.z == 3, "of a Map");

class Calc {
    private static ops: Record<string, (a: number, b: number) => number> = { "+": (a, b) => a + b, "*": (a, b) => a * b };

    static run(op: string, a: number, b: number) {
        return Calc.ops[op](a, b);
    }
}

assert(Calc.run("+", 2, 3) == 5 && Calc.run("*", 2, 3) == 6, "a static Record of functions");

const counts: Record<string, number> = {};
for (const w of "a b a c a".split(" ")) {
    if (w in counts) counts[w]++;
    else counts[w] = 1;
}

assert(counts.a == 3 && counts.b == 1, "counted");
assert(counts.a++ == 3 && counts.a == 4 && --counts.a == 3, "the value");
counts.q++;
assert(isNaN(counts.q) && isNaN(Number(counts.r)), "a missing one");
print("ALL DONE");
