// `Promise.reject(e)` and `.then(f)` before a `.catch(g)` (#1640), and dictionaries among other types (#1595)
let seen = "";

async function bad(): Promise<number> {
    if (seen.length >= 0) throw new Error("x");
    return 1;
}

async function ok() {
    return "v";
}

type Named = { id: string } & { [k: string]: string };
type Entry = string | { [k: string]: string };
function show(e: Entry) {
    if (typeof e === "string") return e;
    return "dict " + e["k"];
}

async function main() {
    Promise.reject(new Error("a")).catch(e => { seen += (e as Error).message + " "; });
    assert(await Promise.reject(new Error("y")).catch(() => 5) == 5);
    Promise.reject(new Error("w")).then(() => { seen += "no "; }).catch(() => { seen += "b "; }).finally(() => { seen += "fin "; });
    ok().then(v => { seen += v + " "; }).catch(e => { seen += "never "; });
    bad().then(v => { seen += "no "; }).catch(e => { seen += "after"; });
    assert(seen == "a b fin v after");

    const d: Named = { id: "q" };
    d.other = "r";
    assert(d.id == "q" && d["id"] == "q" && d["other"] == "r");
    // `console.log` given as a callback (TypeScriptCompiler#1639)
    const each = (f: (x: number, s: string) => void) => f(1, "z");
    each(console.log);
    // (compiled, not called: the WebAssembly runner takes a test that writes to stderr for a failed one)
    if (seen == "") each(console.error);
    ok().then(console.log);
    assert(show("s") == "s" && show({ k: "v" }) == "dict v");
    print("ALL DONE");
}

main();
