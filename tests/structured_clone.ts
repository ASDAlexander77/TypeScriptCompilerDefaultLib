// structuredClone: a copy of a value and of all it holds (TypeScriptCompiler#1718)

type Tree = { v: number; kids: Tree[] };

function config() {
    return { name: "a", tags: ["x", "y"], size: { w: 1, h: 2 } };
}

function main() {
    const a = { a: [1, 2], b: { c: "d" } };
    const c = structuredClone(a);
    c.a.push(3);
    c.b.c = "e";
    assert(c.a.length == 3 && a.a.length == 2, "an array in an object");
    assert(c.b.c == "e" && a.b.c == "d", "an object in an object");

    const before = config();
    const after = structuredClone(before);
    after.tags[0] = "z";
    after.size.w = 10;
    assert(before.tags[0] == "x" && after.tags[0] == "z" && before.size.w == 1, "what a function gives");

    const rows = [{ n: 1 }, { n: 2 }];
    const copied = structuredClone(rows);
    copied[0].n = 5;
    assert(rows[0].n == 1 && copied[0].n == 5 && copied[1].n == 2, "an array of objects");

    const grid = [[1, 2], [3]];
    const grid2 = structuredClone(grid);
    grid2[0][0] = 9;
    assert(grid[0][0] == 1 && grid2[0][0] == 9, "an array of arrays");

    assert(structuredClone(5) == 5 && structuredClone("s") == "s" && structuredClone(true), "plain values");

    const tree: Tree = { v: 1, kids: [{ v: 2, kids: [] }, { v: 3, kids: [{ v: 4, kids: [] }] }] };
    const tree2 = structuredClone(tree);
    tree2.kids[1].kids[0].v = 40;
    assert(tree.kids[1].kids[0].v == 4 && tree2.kids[1].kids[0].v == 40 && tree2.kids.length == 2, "a type of itself");
}

main();
print("ALL DONE");
