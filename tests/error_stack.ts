// An Error's `stack`, as V8 has it: toString()'s first line, then a `    at ...` line for each frame it was made
// from, the closest first. The names depend on the build (a frame is named with --di on Windows, and by the
// JIT; otherwise `program.exe+0x1a2b`), and wasm has no frames, so only the shape is checked here.

class ValidationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ValidationError";
    }
}

function check(condition: boolean, message: string) {
    if (!condition) {
        console.log("fail:", message);
        assert(false, message);
    }
}

function makeError(n: number): Error {
    return n > 0 ? new RangeError("too far: " + n) : new ValidationError("empty");
}

function checkShape(e: Error, firstLine: string) {
    const lines = e.stack.split("\n");
    check(lines[0] == firstLine, "the first line is toString()'s: " + lines[0]);
    for (let i = 1; i < lines.length; i++) {
        check(lines[i].startsWith("    at "), "a frame's line: " + lines[i]);
    }

    check(lines.length <= 11, "at most 10 frames");
}

function main() {
    const range = makeError(3);
    checkShape(range, "RangeError: too far: 3");
    check(range.stack == range.stack, "read twice, the same text");

    const validation = makeError(0);
    checkShape(validation, "ValidationError: empty");

    try {
        throw makeError(1);
    } catch (caught) {
        checkShape(<Error>caught, "RangeError: too far: 1");
    }

    checkShape(new Error(), "Error");

    const replaced = new Error("x");
    replaced.stack = "my own text";
    check(replaced.stack == "my own text", "stack can be given another text");

    // (not printed: tests.sh takes a run that prints "Error" as failed)
    console.log("ALL DONE");
}
