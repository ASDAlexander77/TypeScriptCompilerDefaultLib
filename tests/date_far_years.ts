// The UTC parts, texts and setters of dates of any year (#247): before 1970, before the year 0, past 9999
function is(got: string, want: string) { assert(got === want, got + " for " + want); }
function parts(d: Date) {
    return `${d.getUTCFullYear()} ${d.getUTCMonth()} ${d.getUTCDate()} ${d.getUTCDay()} ${d.getUTCHours()} ${d.getUTCMinutes()} ${d.getUTCSeconds()} ${d.getUTCMilliseconds()}`;
}

is(parts(new Date(0)), "1970 0 1 4 0 0 0 0");
is(parts(new Date(-1)), "1969 11 31 3 23 59 59 999");
is(parts(new Date(951782400000)), "2000 1 29 2 0 0 0 0");
is(parts(new Date(-62167219200000)), "0 0 1 6 0 0 0 0");
is(parts(new Date(-62167219200001)), "-1 11 31 5 23 59 59 999");
is(parts(new Date(8640000000000000)), "275760 8 13 6 0 0 0 0");
is(parts(new Date(-8640000000000000)), "-271821 3 20 2 0 0 0 0");

is(new Date(-62167219200000).toISOString(), "0000-01-01T00:00:00.000Z");
is(new Date(-62167219200001).toISOString(), "-000001-12-31T23:59:59.999Z");
is(new Date(253402300800000).toISOString(), "+010000-01-01T00:00:00.000Z");
is(new Date(-2208988800001).toISOString(), "1899-12-31T23:59:59.999Z");
is(JSON.stringify(new Date(8640000000000000)), '"+275760-09-13T00:00:00.000Z"');
is(new Date(-2208988800000).toUTCString(), "Mon, 01 Jan 1900 00:00:00 GMT");

const d = new Date(Date.UTC(2020, 0, 31));
d.setUTCMonth(1, 29); is(d.toISOString(), "2020-02-29T00:00:00.000Z");
d.setUTCFullYear(2021, 5, 7); is(d.toISOString(), "2021-06-07T00:00:00.000Z");
const l = new Date(2020, 0, 31, 12);
l.setMonth(1, 29); assert(l.getMonth() == 1 && l.getDate() == 29 && l.getHours() == 12, "setMonth");
l.setFullYear(2021, 5, 7); assert(l.getFullYear() == 2021 && l.getMonth() == 5 && l.getDate() == 7, "setFullYear");

// the last second of 1969, which C's calendar functions give as -1, their error
assert(Date.UTC(1969, 11, 31, 23, 59, 59, 500) == -500, "UTC " + Date.UTC(1969, 11, 31, 23, 59, 59, 500));
const e = new Date(-500);
const again = new Date(e.getFullYear(), e.getMonth(), e.getDate(), e.getHours(), e.getMinutes(), e.getSeconds(), 500);
assert(again.getTime() == -500, "local " + again.getTime());

// every day of 800 years, one after another
let day = 0, month = 0, year = 1600;
const lengths = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
for (let t = Date.UTC(1600, 0, 1); year < 2400; t += 86400000) {
    const at = new Date(t);
    if (at.getUTCFullYear() != year || at.getUTCMonth() != month || at.getUTCDate() != day + 1) { assert(false, at.toISOString()); }
    const leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    day++;
    if (day == lengths[month] + (month == 1 && leap ? 1 : 0)) { day = 0; month++; if (month == 12) { month = 0; year++; } }
}
print("ALL DONE");
