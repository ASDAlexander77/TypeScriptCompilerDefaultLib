// toFixed, toExponential and toPrecision as JavaScript writes them (TypeScriptCompiler#1689)

function same(text: string, expected: string) {
    if (text != expected) print(text, expected);
    assert(text == expected);
}

same((123.456).toExponential(2), "1.23e+2");
same((0.00015).toExponential(), "1.5e-4");
same((5).toExponential(1), "5.0e+0");
same((0).toExponential(), "0e+0");
same((-25).toExponential(0), "-3e+1");
same((1e21).toExponential(), "1e+21");
same((2.5).toFixed(0), "3");
same((-2.5).toFixed(0), "-3");
same((1.25).toFixed(1), "1.3");
same((1.45).toFixed(1), "1.4");
same((1.005).toFixed(2), "1.00");
same((0).toFixed(2), "0.00");
same((1e21).toFixed(2), "1e+21");
same((1.5).toPrecision(4), "1.500");
same((1234567).toPrecision(3), "1.23e+6");
same((0.0000001234).toPrecision(2), "1.2e-7");
same((0.00001234).toPrecision(2), "0.000012");
same((99.99).toPrecision(3), "100");
same((12).toPrecision(), "12");
print("ALL DONE");
