// file-level variables named as the C functions this library declares (TypeScriptCompiler#1668)
function add(line: string) {
    log.push(line);
}

const log: string[] = [];
const floor = (n: number) => "floor " + n;
let time = 5;
const { exp, pow: [sin] } = { exp: "e", pow: ["s"] };

function main() {
    add("a");
    add("b");
    time++;
    assert(log.join(" ") == "a b" && floor(2.5) == "floor 2.5" && time == 6 && exp == "e" && sin == "s");
    assert(Math.floor(2.5) == 2 && Math.log(1) == 0 && Math.sin(0) == 0 && Math.exp(0) == 1);
    const round = "local";
    assert(round.length == 5 && Math.round(2.5) == 3);
    print("ALL DONE");
}

main();
