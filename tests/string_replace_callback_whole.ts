// What a replace callback is given: the match, its groups, where it is and the whole text (#233: no copy of it for each)
let r = "";
const s = "a1b22c333";
assert(s.replace(/[a-z](\d+)/g, (m, d, at, whole) => { r += m + "|" + d + "|" + at + "|" + whole + ";"; return "<" + d + ">"; }) == "<1><22><333>");
assert(r == "a1|1|0|a1b22c333;b22|22|2|a1b22c333;c333|333|5|a1b22c333;", r);

r = "";
assert("x-x".replaceAll("x", (m, at, whole) => { r += m + at + whole + ";"; return "y"; }) == "y-y" && r == "x0x-x;x2x-x;", r);

// the texts given are kept after the call, when the text itself is let go
function keep(kept: string[]) {
    let t = "";
    for (let i = 0; i < 300; i++) t += "k" + i % 10 + ",";
    assert(t.replace(/k(\d)/g, (m, d, at, whole) => { if (at % 300 == 0) kept.push(whole); return d; }).length == 600);
    assert(t.replaceAll("k1", (m, at, whole) => { if (at == 3) kept.push(whole); return m; }) == t);
}

const kept: string[] = [];
keep(kept);
assert(kept.length == 4 && kept[0].length == 900 && kept[2].substring(0, 6) == "k0,k1," && kept[3].length == 900);

print("ALL DONE");
