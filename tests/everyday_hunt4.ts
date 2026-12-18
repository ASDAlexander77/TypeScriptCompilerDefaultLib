// not own: a Map of function arrays, flat with a depth (elements boxed as `any`)
// includes(NaN), case mapping beyond ASCII, performance.now, a replacer array, toLocaleString, a Map of function
// arrays, flat with a depth, parseInt with a radix out of range (TypeScriptCompiler#1823, #1825, #1827, #1828, #1830,
// #1831, #1834, #1841)
function main() {
    assert([NaN].includes(NaN) && [1, NaN].includes(NaN) && [NaN].indexOf(NaN) == -1 && !([1, 2].includes(3)));

    assert("äöü éà ß".toUpperCase() == "ÄÖÜ ÉÀ SS" && "ÄÖÜ".toLowerCase() == "äöü" && "Straße".toLocaleUpperCase() == "STRASSE");
    assert("Привет Мир".toUpperCase() == "ПРИВЕТ МИР" && "ΑΒΓ".toLowerCase() == "αβγ" && "abc".toUpperCase() == "ABC");

    const t = performance.now();
    assert(performance.now() >= t);

    assert(JSON.stringify({ a: 1, b: 2, c: 3 }, ["a", "c"]) == "{\"a\":1,\"c\":3}");
    assert(JSON.stringify({ x: { a: 1, z: 2 }, a: [{ a: 3, q: 4 }] }, ["a", "x"]) == "{\"a\":[{\"a\":3}],\"x\":{\"a\":1}}");

    assert((1234567.891).toLocaleString("en-US") == "1,234,567.891" && (1234.5).toLocaleString() == "1,234.5");
    assert((0.5).toLocaleString("en-US", { style: "percent" }) == "50%");
    assert((3).toLocaleString("en-US", { minimumFractionDigits: 2 }) == "3.00" && (-1234.5678).toLocaleString() == "-1,234.568");

    const m = new Map<string, (() => void)[]>();
    m.set("x", [() => {}]);
    assert(m.size == 1);

    const nested = [1, [2, [3, [4]]]];
    assert(nested.flat(Infinity).join() == "1,2,3,4" && nested.flat(2).length == 4 && [[1], [2]].flat(1).join() == "1,2");
    assert([[1, 2], [3]].flat().length == 3);

    assert(parseInt("10", 1) == 0 && parseInt("10", 37) == 0 && parseInt("10", 2) == 2);

    print("ALL DONE");
}
