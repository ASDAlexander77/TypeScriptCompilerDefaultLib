// The terminal's part of console. The tests run without one: a pipe or a file gets no styles, and readHidden reads as
// readLine does (tests/console_terminal.stdin).

function styles() {
    process.unsetEnv("NO_COLOR");
    process.unsetEnv("FORCE_COLOR");
    assert(console.styleText("red", "a") == "a", "no terminal, no style");
    assert(console.styleText("red", "a", "stderr") == "a", "nor on stderr");

    process.setEnv("FORCE_COLOR", "1");
    assert(console.styleText("red", "é") == "\x1b[31mé\x1b[39m", "red");
    assert(console.styleText("bold", "a", "stderr") == "\x1b[1ma\x1b[22m", "bold");
    assert(console.styleText("gray", "a") == "\x1b[90ma\x1b[39m", "gray");
    assert(console.styleText("inverse", "") == "\x1b[7m\x1b[27m", "no text");
    assert(console.styleText("bold", console.styleText("red", "a")) == "\x1b[1m\x1b[31ma\x1b[39m\x1b[22m", "two");
    assert(console.styleText("red", "a" + console.styleText("blue", "b") + "c")
        == "\x1b[31ma\x1b[34mb\x1b[39m\x1b[31mc\x1b[39m", "red again after the blue");

    process.setEnv("NO_COLOR", "1");
    assert(console.styleText("red", "a").length > 1, "FORCE_COLOR comes first");
    process.setEnv("FORCE_COLOR", "0");
    assert(console.styleText("red", "a") == "a", "0 is off");
    process.unsetEnv("FORCE_COLOR");
    process.unsetEnv("NO_COLOR");
}

function main() {
    assert(!console.isTerminal() && !console.isTerminal("stdout"), "stdout");
    assert(!console.isTerminal("stdin"), "stdin");
    assert(console.columns() == 80 && console.columns(100) == 100, "columns");
    console.clear();
    styles();

    assert(console.readHidden() == "sécret", "hidden");
    assert(console.readLine() == "shown", "and the next line");
    assert(console.readHidden() == "", "an empty one");
    assert(console.readHidden("") == "last", "one without a line break");
    assert(console.readHidden() == null, "the end");
    console.log("ALL DONE");
}
