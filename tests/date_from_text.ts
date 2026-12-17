// `new Date("2024-03-10")`, `new Date(date)`: the text was taken for a number, 1970 (TypeScriptCompiler#1687)

const day = 86400000;
assert(new Date("2024-03-10").getTime() == 1710028800000, "a day");
assert(new Date("2024-03-10T01:02:03.456Z").toISOString() == "2024-03-10T01:02:03.456Z", "a time");
assert(new Date("2024-02-28T12:00:00+02:00").toISOString() == "2024-02-28T10:00:00.000Z", "an offset");
const date = new Date("2024-03-10");
assert(new Date(date).getTime() == date.getTime(), "a date");
assert(new Date(date.getTime() + day).toISOString() == "2024-03-11T00:00:00.000Z", "a number");
assert(new Date(1.5e12).getTime() == 1500000000000 && new Date(0).getTime() == 0, "numbers");
assert(new Date(2024, 1, 29).getMonth() == 1, "parts");

function daysBetween(from: string, to: string) {
    return Math.round((new Date(to).getTime() - new Date(from).getTime()) / day);
}

assert(daysBetween("2024-02-28", "2024-03-01") == 2, "days");
print("ALL DONE");
