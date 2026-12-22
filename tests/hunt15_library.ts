// TypeScriptCompiler#1975, #2160, #2163, #2170, #2171: Intl, date texts, bigints in a radix, regular expressions with a
// lookbehind, typed arrays over a buffer
function same(got: string, wanted: string) {
    if (got != wanted) {
        print("got:", got, "wanted:", wanted);
        assert(false, "a text differs");
    }
}

function main() {
    const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
    same(usd.format(1234567.891), "$1,234,567.89");
    same(usd.format(-3), "-$3.00");
    same(new Intl.NumberFormat("en-US", { style: "currency", currency: "JPY" }).format(1234.5), "¥1,235");
    same(new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(1999.5), "$2,000");
    same(new Intl.NumberFormat("en-US", { minimumFractionDigits: 2 }).format(3), "3.00");
    same(new Intl.NumberFormat("en-US").format(1234.5), "1,234.5");
    same(1234567n.toLocaleString(), "1,234,567");
    same((-123n).toLocaleString(), "-123");

    const d = new Date(Date.UTC(2024, 1, 29, 12, 30, 45));
    same(new Intl.DateTimeFormat("en-US", { timeZone: "UTC" }).format(d), "2/29/2024");
    same(new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(d), "February 29, 2024");
    same(d.toUTCString(), "Thu, 29 Feb 2024 12:30:45 GMT");
    same(new Date(2020, 0, 1).toDateString(), "Wed Jan 01 2020");
    assert(new Date(2020, 0, 1, 5, 6, 7).toTimeString().startsWith("05:06:07 GMT"));

    same(255n.toString(16), "ff");
    same((-5n).toString(2), "-101");
    same((-9223372036854775807n - 1n).toString(16), "-8000000000000000");

    same("price $42, £17".replace(/(?<=\$)(\d+)/g, "[$1|$&]"), "price $[42|42], £17");
    assert(!/(?<!x)y/.test("xy") && /(?<!x)y/.test("zy"));
    same("camelCaseText".split(/(?<=[a-z])(?=[A-Z])/).join("|"), "camel|Case|Text");
    const found = /(?<year>\d{4})(?<!19\d\d)-(?<mon>\d\d)/.exec("1999-01 2024-05")!;
    same(found[0] + "@" + found.index + found.groups!["mon"], "2024-05@805");
    same(/(?<=(\d+)(\d+))$/.exec("1053")!.slice(1).join(), "1,053");
    same("xÿé1".replace(/(?<=é)\d/, "!"), "xÿé!");
    same("line1\nline2".replace(/(?<=^line)\d/gm, "#"), "line#\nline#");
    same("x".repeat(20000).replace(/(?<=x)x+/, "y"), "xy");
    let refused = false;
    try {
        new RegExp("(?<=a");
    } catch (e) {
        refused = true;
    }
    assert(refused, "an unfinished lookbehind");

    if (__MEMORY_MODEL__ != "own") {
        // (under own a buffer owns its bytes alone, and a typed array over it is refused)
        const buffer = new ArrayBuffer(8);
        const words = new Uint16Array(buffer, 2, 2);
        const all = new Uint8Array(buffer);
        const ints = new Int32Array(buffer);
        words[0] = 258;
        same(`${all[2]} ${all[3]} ${ints[0]} ${words.length} ${words.byteOffset}`, "2 1 16908288 2 2");
        all[7] = 5;
        same(`${new DataView(buffer).getUint8(7)} ${words[1]}`, "5 0");
        refused = false;
        try {
            new Uint16Array(buffer, 1);
        } catch (e) {
            refused = e instanceof RangeError;
        }
        assert(refused, "an offset between elements");
    }

    print("ALL DONE");
}
