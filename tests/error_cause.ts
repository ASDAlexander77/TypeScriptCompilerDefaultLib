// `new Error(message, { cause })` (TypeScriptCompiler#1702)

class NotFound extends Error {
    constructor(message: string, options?: { cause?: any }) {
        super(message, options);
        this.name = "NotFound";
    }
}

class Missing extends NotFound {
    constructor(message: string, options?: { cause?: any }) {
        super(message, options);
        this.name = "Missing";
    }
}

const outer = new Error("outer", { cause: <any>"why" });
assert(outer.message == "outer" && <string>outer.cause == "why", "cause");
assert(new Error("plain").cause === undefined, "none");
assert(<string>new TypeError("t", { cause: <any>"c" }).cause == "c", "a TypeError's");
const file = new Error("m", "a.ts", 5);
assert(file.filename == "a.ts" && file.line == 5 && file.cause === undefined, "a file's name");

let seen = "";
try {
    throw new Missing("x", { cause: <any>"y" });
} catch (e: Error) {
    seen = e.name + e.message + <string>e.cause;
}

assert(seen == "Missingxy", "a subclass");
print("ALL DONE");
