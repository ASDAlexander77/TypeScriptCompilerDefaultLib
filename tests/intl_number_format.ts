// Intl.NumberFormat (TypeScriptCompiler#1975): formats a number as its toLocaleString does, with the same options - en-US
// grouping, fraction digits, percent and currency.
function main() {
    assert(new Intl.NumberFormat("en-US", { minimumFractionDigits: 2 }).format(3) == "3.00", "minimum fraction digits");
    assert(new Intl.NumberFormat("en-US").format(1234.5) == "1,234.5", "grouping");
    assert(new Intl.NumberFormat().format(1234567.891) == "1,234,567.891", "no locale");
    assert(new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(2.5) == "3", "maximum fraction digits");
    assert(new Intl.NumberFormat("en-US", { useGrouping: false }).format(12345) == "12345", "no grouping");
    assert(new Intl.NumberFormat("en-US", { style: "percent" }).format(0.256) == "26%", "percent");
    const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
    assert(usd.format(1234.5) == "$1,234.50" && usd.format(-3) == "-$3.00", "currency");
    assert(new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" }).format(9.99) == "€9.99", "euro");
    assert((5).toLocaleString("en-US", { style: "currency", currency: "USD" }) == "$5.00", "toLocaleString's currency");
    const prices = [1.5, 20, 300].map(p => usd.format(p));
    assert(prices.join(" ") == "$1.50 $20.00 $300.00", "one formatter, many numbers");
    print("ALL DONE");
}
