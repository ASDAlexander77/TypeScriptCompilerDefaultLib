// Error has JavaScript's `name` and `toString()`: "Error: boom", "RangeError: out", the name alone without a
// message. A subclass may set its own name. An Error printed or made a string was refused (no toString), and a
// caught one held in `any` printed "[object Object]".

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

function main() {
    const e = new Error("boom");
    check(e.name == "Error", "the name");
    check(e.toString() == "Error: boom", "toString");
    check(`${e}` == "Error: boom", "in a template");
    check("" + e == "Error: boom", "added to a string");
    check(e.message == "boom", "the message is kept");

    check(new Error().toString() == "Error", "no message: the name alone");
    check(new Error("").toString() == "Error", "an empty message: the name alone");

    check(new RangeError("out").toString() == "RangeError: out", "RangeError");
    check(new TypeError("bad").name == "TypeError", "TypeError's name");
    check(new SyntaxError("x").toString() == "SyntaxError: x", "SyntaxError");
    check(new ReferenceError("y").toString() == "ReferenceError: y", "ReferenceError");

    const v = new ValidationError("too short");
    check(v.toString() == "ValidationError: too short", "a subclass's own name");
    check(v instanceof Error, "still an Error");

    try {
        throw new RangeError("thrown");
    } catch (caught) {
        check(caught instanceof RangeError, "caught as itself");
        const asError = <Error>caught;
        check(asError.toString() == "RangeError: thrown", "a caught error's text");
    }

    // (nothing printed: tests.sh takes a run that prints "Error" as failed)
    const printed = `${e} ${v}`;
    check(printed == "Error: boom ValidationError: too short", "both in one template");
    console.log("ALL DONE");
}
