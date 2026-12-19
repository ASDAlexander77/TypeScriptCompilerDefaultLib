// Number.MIN_VALUE is the smallest positive number, 5e-324, a subnormal one; it was C's DBL_MIN,
// 2.2250738585072014e-308, the smallest normal one (TypeScriptCompiler#1943).
function main() {
    assert(Number.MIN_VALUE > 0);
    assert(Number.MIN_VALUE / 2 == 0);
    assert(Number.MIN_VALUE < 2.2250738585072014e-308);
    print("ALL DONE");
}
