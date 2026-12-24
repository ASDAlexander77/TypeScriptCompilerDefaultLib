// What Node gives for Math.sign of 0, -0 and NaN, and Number.isInteger of numbers past 64 bits (#196); called directly, and
// as values
function isSame(a: number, b: number): boolean {
    return a !== a ? b !== b : a === b && 1 / a === 1 / b;
}

const values = [5.5, -5.5, 0, -0.0, NaN, Infinity, -Infinity, 1e300, 5e-324];
const signs = [1, -1, 0, -0.0, NaN, 1, -1, 1, 1];
const byMap = values.map((v: number) => Math.sign(v));
for (let i = 0; i < values.length; i++) {
    assert(isSame(Math.sign(values[i]), signs[i]));
    assert(isSame(byMap[i], signs[i]));
}

const numbers = [1e300, -1e300, 9223372036854775808, 5, -5, 0, -0.0, 5.5, -0.5, NaN, Infinity, -Infinity, 5e-324];
const isWhole = Number.isInteger;
for (let i = 0; i < numbers.length; i++) {
    assert(Number.isInteger(numbers[i]) == i < 7);
    assert(isWhole(numbers[i]) == i < 7);
}

assert(Number.isSafeInteger(9007199254740991) && !Number.isSafeInteger(9007199254740992) && !Number.isSafeInteger(1e300));

console.log("ALL DONE");
