// not own: a value has one owner there, the record, and what Object.values and Object.entries give is a copy
// Object.values and Object.entries of a record give the arrays it holds (TypeScriptCompiler#2398): those of an array of
// strings were copies, and a write to one was lost
function main() {
    const v: string[] = ["a", "b"];
    const w: Record<string, string[]> = { f: v };

    const values = Object.values(w);
    values[0][0] = "1";
    assert(v.join() == "1,b");

    const l = Object.entries(w)[0][1];
    l[0] = "2";
    l.push("p");
    assert(v.join() == "2,b,p");
    assert(w["f"].length == 3);

    for (const [k, x] of Object.entries(w)) {
        x[1] = k;
    }

    assert(v.join() == "2,f,p");

    const n: number[] = [1.5, 2];
    const wn: Record<string, number[]> = { f: n };
    Object.entries(wn)[0][1][0] = 9;
    Object.values(wn)[0].push(3);
    assert(n.join() == "9,2,3");

    const rows: string[][] = [["x"]];
    const wr: Record<string, string[][]> = { f: rows };
    Object.values(wr)[0][0][0] = "y";
    assert(rows[0][0] == "y");
}

main();
print("ALL DONE");
