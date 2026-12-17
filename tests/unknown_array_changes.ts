// not own
// The methods that change the array of a value known to hold one by Array.isArray (TypeScriptCompiler#1707)

function changed(x: unknown, how: string) {
    if (!Array.isArray(x)) return "no";
    switch (how) {
        case "sort": x.sort((a, b) => (a as number) - (b as number)); break;
        case "reverse": x.reverse(); break;
        case "shift": return "" + x.shift();
        case "unshift": return "" + x.unshift(0);
        case "splice": return x.splice(1, 1).join();
        case "fill": x.fill(7); break;
        case "pushAll": x.push(...[8, 9]); break;
    }

    return "";
}

function main() {
    const a = [3, 1, 2];
    changed(a, "sort");
    assert(a.join() == "1,2,3", "sort");
    changed(a, "reverse");
    assert(a.join() == "3,2,1", "reverse");
    assert(changed(a, "shift") == "3" && a.join() == "2,1", "shift");
    assert(changed(a, "unshift") == "3" && a.join() == "0,2,1", "unshift");
    assert(changed(a, "splice") == "2" && a.join() == "0,1", "splice");
    changed(a, "pushAll");
    assert(a.join() == "0,1,8,9", "push of a spread");
    changed(a, "fill");
    assert(a.join() == "7,7,7,7", "fill");

    const words: any = ["b", "c", "a"];
    if (Array.isArray(words)) {
        assert(words.sort().join() == "a,b,c" && words[0] === "a", "sort of strings, and what it gives");
    }
}

main();
print("ALL DONE");
