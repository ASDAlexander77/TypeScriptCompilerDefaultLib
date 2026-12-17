// reduce and reduceRight of integers with a function of numbers and no initial value (TypeScriptCompiler#1712)

const add = (a: number, b: number): number => a + b;
const minus = (a: number, b: number): number => a - b;
const gcd = (a: number, b: number): number => b ? gcd(b, a % b) : a;

assert([12, 18, 24].reduce(add) == 54, "add");
assert([12, 18, 24].reduce(gcd) == 6, "gcd");
assert([12, 18, 24].reduce((a, b) => gcd(a, b)) == 6, "an arrow");
assert([1, 2, 10].reduceRight(minus) == 7, "from the right");
assert([1.5, 2].reduce(add) == 3.5, "numbers");
assert([5].reduce(add) == 5, "one element");
assert([1, 2].reduce(add, 10) == 13, "an initial value");
assert(["a", "b"].reduce((a, b) => a + b) == "ab", "strings");
print("ALL DONE");
