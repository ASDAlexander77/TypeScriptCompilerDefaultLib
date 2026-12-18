// reduce with a written type argument and a seed, a replacement's $<name>, Error.toString with an empty name, EvalError and
// AggregateError, the Date setters' results, ArrayBuffer.slice past int's range, a year-only date
// (TypeScriptCompiler#1879, #1873, #1903, #1913, #1901, #1909, #1893)
function sumOf<T>(xs: T[], f: (t: T) => number): number {
    return xs.reduce<number>((acc, x) => acc + f(x), 0);
}

function main() {
    assert(sumOf([1, 2, 3], (x) => x * 2) == 12);
    const words = ["a", "bb", "ccc"];
    assert(words.reduce<number>((n, w) => n + w.length, 0) == 6);

    const re = /(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})/;
    assert("2024-03-15".replace(re, "$<day>/$<month>/$<year>") == "15/03/2024");
    assert("xyxy".replace(/(?<a>x)(?<b>y)/g, "[$<b>$<a>]") == "[yx][yx]");
    assert("xy".replace(/(?<a>x)/, "$<zz>-$$") == "-$y");

    const e = new Error("message");
    e.name = "";
    assert(e.toString() == "message");
    assert(new EvalError("x").name == "EvalError" && new EvalError("x").toString() == "EvalError: x");
    const all = new AggregateError([], "none");
    assert(all.name == "AggregateError" && all.message == "none" && all.errors.length == 0);

    const d = new Date(Date.UTC(2016, 6, 1));
    assert(d.setUTCMinutes(23) == Date.UTC(2016, 6, 1, 0, 23));
    assert(d.setUTCHours(1) == d.getTime() && d.setTime(5) == 5);

    const b = new ArrayBuffer(8);
    assert(b.slice(0x100000000, 7).byteLength == 0 && b.slice(-3).byteLength == 3 && b.slice(2, 5).byteLength == 3);

    assert(new Date("1970").getTime() == 0 && new Date("1970-02").getTime() == 2678400000);

    print("ALL DONE");
}
