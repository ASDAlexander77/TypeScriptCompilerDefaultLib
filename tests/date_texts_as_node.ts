// What Date.parse reads is what Node reads (#246): ISO forms with a part of the time, zones, the texts of String(date) and of
// HTTP, month names, slashes, times after noon, years before 1970 and past 9999, and texts that are no date
function utc(text: string, want: number) { const got = Date.parse(text); assert(got === want || (isNaN(got) && isNaN(want)), text + " " + got); }
function local(text: string, year: number, month: number, day: number, hour: number, minute: number, second: number) {
    const got = Date.parse(text), want = new Date(year, month, day, hour, minute, second).getTime();
    assert(got === want, text + " " + got + " " + want);
}

const second = Date.UTC(2024, 0, 2, 3, 4, 5);
utc("2024", 1704067200000);
utc("2024-02", 1706745600000);
utc("2024-01-02", 1704153600000);
utc("2024-01-02T03:04Z", second - 5000);
utc("2024-01-02T03:04+02:00", second - 5000 - 7200000);
utc("2024-01-02T03:04:05Z", second);
utc("2024-01-02T03:04:05.6Z", second + 600);
utc("2024-01-02T03:04:05.678Z", second + 678);
utc("2024-01-02T03:04:05.6789Z", second + 678);
utc("2024-01-02T24:00:00Z", 1704240000000);
utc("Tue, 02 Jan 2024 03:04:05 GMT", second);
utc("Tue Jan 02 2024 03:04:05 GMT+0100", second - 3600000);
utc("Tue Jan 02 2024 03:04:05 GMT+0100 (Central European Standard Time)", second - 3600000);
utc("1969-12-31T23:59:59.999Z", -1);
utc("1969-12-31T23:59:59Z", -1000);
utc("1970-01-01T00:59:59.9999+01:00", -1);
utc("+012024-01-01T00:00:00Z", 317273587200000);
utc("-000001-01-01T00:00:00Z", -62198755200000);
utc("+275760-09-13T00:00:00.000Z", 8640000000000000);

local("2024-01-02T03:04", 2024, 0, 2, 3, 4, 0);
local("2024-01-02 03:04:05", 2024, 0, 2, 3, 4, 5);
local("2024-01-02 03:04:05 PM", 2024, 0, 2, 15, 4, 5);
local("1/2/2024", 2024, 0, 2, 0, 0, 0);
local("1/2/2024 12:00 AM", 2024, 0, 2, 0, 0, 0);
local("Jan 2, 2024", 2024, 0, 2, 0, 0, 0);
local("2 January 2024 13:14", 2024, 0, 2, 13, 14, 0);

for (const text of ["", "nope", "2024-13-01T00:00:00.999Z", "2024-13", "2024-00-01", "2024-01-32", "2024-01-02T25:00:00Z", "2024-01-02T03:60:00Z",
    "2024-01-02T03:04:05Zjunk", "2024-01-02T24:00:01Z", "+275760-09-13T00:00:00.001Z"]) utc(text, NaN);
print("ALL DONE");
