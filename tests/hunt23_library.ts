// A record of `any` read as entries (TypeScriptCompiler#2337): the entry of an `any` was taken for a string's
function same(a: string, b: string) {
    if (a !== b) {
        print("FAILED: got", a, "expected", b);
        throw "FAILED";
    }
}

function recordOfAny() {
    const o: Record<string, any> = { a: 1, b: "x" };
    let text = "";
    for (const [k, v] of Object.entries(o)) {
        text += k + "=" + v + ";";
    }

    same(text, "a=1;b=x;");
}

function recordOfStrings() {
    const o: Record<string, string> = { a: "p", b: "q" };
    let text = "";
    for (const [k, v] of Object.entries(o)) {
        text += k + "=" + v + ";";
    }

    same(text, "a=p;b=q;");
}

function main() {
    recordOfAny();
    recordOfStrings();
    print("ALL DONE");
}
