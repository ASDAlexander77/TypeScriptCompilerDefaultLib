// dates before 1970 (TypeScriptCompiler#1762: the C library of Windows has none)
function main() {
    const d = new Date("1960-05-01T10:00:00.250Z");
    assert(d.getTime() == -305128799750, "parsed");
    assert(d.toISOString() == "1960-05-01T10:00:00.250Z", d.toISOString());
    assert(new Date(-86400000).toISOString() == "1969-12-31T00:00:00.000Z", "a day before");

    const u = new Date(Date.UTC(1950, 1, 3));
    assert(u.getUTCFullYear() == 1950 && u.getUTCMonth() == 1 && u.getUTCDate() == 3 && u.getUTCDay() == 5, "fields");
    assert(new Date("1900-03-01").getTime() - new Date("1900-02-28").getTime() == 86400000, "1900 is no leap year");
    assert(new Date("2000-03-01").getTime() - new Date("2000-02-28").getTime() == 2 * 86400000, "2000 is one");

    // months beyond the year
    assert(new Date(Date.UTC(1960, 14, 1)).toISOString() == "1961-03-01T00:00:00.000Z", "14 months");
    assert(new Date(Date.UTC(1960, -1, 1)).toISOString() == "1959-12-01T00:00:00.000Z", "a month before");

    // a local time gives its own fields back
    const l = new Date(1955, 6, 4, 13, 30, 15, 40);
    assert(l.getFullYear() == 1955 && l.getMonth() == 6 && l.getDate() == 4 && l.getHours() == 13 && l.getMinutes() == 30
        && l.getSeconds() == 15 && l.getMilliseconds() == 40, "local");
    assert(l.toString() != "", "text");

    // every day of some years, there and back
    for (let day = -40000; day < 40000; day += 37) {
        const t = day * 86400000 + 3723004;
        const x = new Date(t);
        assert(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), x.getUTCHours(), x.getUTCMinutes(), x.getUTCSeconds(),
            x.getUTCMilliseconds()) == t, "there and back");
    }

    print("ALL DONE");
}
