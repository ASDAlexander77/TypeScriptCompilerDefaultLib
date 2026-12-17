// `new Error(message, { cause })` (TypeScriptCompiler#1702) and the name of an object's class (#1691)

class NotFound extends Error {
    constructor(message: string, options?: { cause?: any }) {
        super(message, options);
        this.name = this.constructor.name;
    }
}

class Missing extends NotFound {
}

const outer = new Error("outer", { cause: "why" });
assert(outer.message == "outer" && <string>outer.cause == "why", "cause");
assert(new Error("plain").cause === undefined, "none");
assert(<string>new TypeError("t", { cause: "c" }).cause == "c", "a TypeError's");
const file = new Error("m", "a.ts", 5);
assert(file.filename == "a.ts" && file.line == 5 && file.cause === undefined, "a file's name");

let seen = "";
try {
    throw new Missing("x", { cause: "y" });
} catch (e: Error) {
    seen = e.name + e.message + <string>e.cause + e.constructor.name;
    assert(e.constructor === Missing && e.constructor !== Error, "its class");
}

assert(seen == "MissingxyMissing", "a subclass");
print("ALL DONE");
