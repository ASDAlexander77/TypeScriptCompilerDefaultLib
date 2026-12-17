// an invalid Date: its number is NaN, its text says so (TypeScriptCompiler#1748)
function check(d: Date) {
    assert(isNaN(d.getTime()) && isNaN(d.valueOf()), "NaN");
    assert(d.toString() == "Invalid Date" && d.toUTCString() == "Invalid Date" && d.toDateString() == "Invalid Date", "text");
    assert(JSON.stringify(d) == "null", "JSON");
    let name = "";
    try {
        print(d.toISOString());
    } catch (e) {
        name = (e as Error).name;
    }

    assert(name == "RangeError", "toISOString throws");
}

function main() {
    check(new Date("nope"));
    check(new Date(NaN));
    check(new Date(8.64e15 + 1000));
    const d = new Date("x");
    d.setDate(3);
    d.setHours(1);
    check(d);
    check(new Date(d));
    d.setTime(5);
    assert(d.getTime() == 5, "a valid time again");
    d.setTime(NaN);
    check(d);
    assert(JSON.stringify({ d: new Date("x") }) == '{"d":null}', "JSON of one in an object");
    assert(isNaN(Date.parse("nope")), "parse");
    assert(new Date(8.64e15).getTime() == 8.64e15 && new Date(0).getTime() == 0, "the last valid one");
    assert(!(new Date("x") < new Date(0)) && !(new Date("x") > new Date(0)), "compares with none");

    const before = new Date(-1);
    assert(before.toISOString() == "1969-12-31T23:59:59.999Z", before.toISOString());
    assert(before.getMilliseconds() == 999 && before.getTime() == -1, "before 1970");
    print("ALL DONE");
}
