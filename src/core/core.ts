const LC_COLLATE = 1;

// `message` stays the first field, right after the vtable: the report of an uncaught exception reads it there
// (TypeScriptCompiler's UncaughtException.h). `name` comes after the constructor's fields, so it is a field a
// subclass may set (`this.name = "ValidationError"`), as in JavaScript.
// `new Error(message, { cause: e })`
export type ErrorOptions = { cause?: any };

export class Error {
    public message?: string;

    public filename?: string;

    public line?: int;

    // (the second argument: the options, as in JavaScript, or a file's name as Firefox has it)
    public constructor(message?: string, filename?: string | ErrorOptions, line?: int) {
        this.message = message;
        this.line = line;
        if (typeof filename == "string") {
            this.filename = filename;
        } else if (filename !== undefined) {
            this.cause = filename.cause;
        }

        // where it is made: the return addresses, named only when `stack` is read. 32, as the library's own
        // frames (the capture, the constructors) come first and are left out: the program's are after them
        const frames: index[] = [];
        frames.length = 32;
        frames.length = error_stack_capture(<Opaque>Ref(frames[0]), 32);
        this.stackFrames = frames;
    }

    public name: string = "Error";

    private stackFrames: index[];

    private stackText?: string;

    // what led to it (TypeScriptCompiler#1702)
    public cause?: any;

    // JavaScript's Error.prototype.toString: "Name: message", or the name alone when there is no message, the
    // message alone when the name is empty (TypeScriptCompiler#1903)
    public toString(): string {
        const message = this.message;
        if (message === undefined || message == "") {
            return this.name;
        }

        if (this.name == "") {
            return message;
        }

        return this.name + ": " + message;
    }

    // As V8 has it: the first line is toString()'s, then a line for each frame it was made from, the closest
    // first (`    at f (a.ts:7)`; a frame is named with --di on Windows, and by the JIT). The frames are
    // named the first time it is read, and it may be given another text. wasm has no frames: the first line alone.
    public get stack(): string {
        let text = this.stackText;
        if (text === undefined) {
            const frames = this.stackFrames;
            const length = frames.length > 0 ? error_stack_text(<Opaque>Ref(frames[0]), frames.length) : 0;
            let lines = length > 0 ? __os_text(length) : "";
            if (lines.endsWith("\n")) {
                lines = lines.substring(0, lines.length - 1);
            }

            text = lines.length > 0 ? this.toString() + "\n" + lines : this.toString();
            this.stackText = text;
        }

        return text;
    }

    public set stack(value: string) {
        this.stackText = value;
    }
}

export class RangeError extends Error {
    public constructor(message?: string, filename?: string | ErrorOptions, line?: int) {
        super(message, filename, line);
        this.name = "RangeError";
    }
}

export class TypeError extends Error {
    public constructor(message?: string, filename?: string | ErrorOptions, line?: int) {
        super(message, filename, line);
        this.name = "TypeError";
    }
}

export class SyntaxError extends Error {
    public constructor(message?: string, filename?: string | ErrorOptions, line?: int) {
        super(message, filename, line);
        this.name = "SyntaxError";
    }
}

export class URIError extends Error {
    public constructor(message?: string, filename?: string | ErrorOptions, line?: int) {
        super(message, filename, line);
        this.name = "URIError";
    }
}

export class ReferenceError extends Error {
    public constructor(message?: string, filename?: string | ErrorOptions, line?: int) {
        super(message, filename, line);
        this.name = "ReferenceError";
    }
}

// JavaScript's EvalError, which nothing here throws (there is no eval), and AggregateError, the errors of
// Promise.any when every promise fails (TypeScriptCompiler#1913)
export class EvalError extends Error {
    public constructor(message?: string, filename?: string | ErrorOptions, line?: int) {
        super(message, filename, line);
        this.name = "EvalError";
    }
}

// (a function: -mm=own refuses the test of an element where it narrows it)
function isError(value: any): boolean {
    return value instanceof Error;
}

function sameError(name: string, message: string): Error {
    const made = new Error(message);
    made.name = name;
    return made;
}

export class AggregateError extends Error {
    public errors: any[];

    // (a copy of the errors: -mm=own can't make the caller give its array up)
    public constructor(errors: any[], message?: string, options?: ErrorOptions) {
        super(message, options);
        if (__MEMORY_MODEL__ == "own") {
            // (an `any` holding an object can't be copied there: an error is made again, with its name and its message,
            // and what is neither an error nor a number is its text, TypeScriptCompiler#2196)
            this.errors = [];
            for (let i = 0; i < errors.length; i++) {
                if (isError(errors[i])) {
                    this.errors.push(sameError(`${(<Error>errors[i]).name}`, `${(<Error>errors[i]).message}`));
                } else if (typeof errors[i] == "number") {
                    this.errors.push(<number>errors[i]);
                } else {
                    this.errors.push(`${errors[i]}`);
                }
            }
        } else {
            this.errors = errors.slice();
        }

        this.name = "AggregateError";
    }
}

// An error thrown while another was already on its way out, as DisposableStack's dispose() throws
// when more than one resource fails: `error` is the newer, `suppressed` the one it hid.
export class SuppressedError extends Error {
    public constructor(public error: any, public suppressed: any, message?: string) {
        super(message);
        this.name = "SuppressedError";
    }
}

// What a wait throws when the user stops the program: see process.untilStopped.
export class StopError extends Error {
    public constructor(message?: string) {
        super(message ?? "The program was stopped");
        this.name = "StopError";
    }
}

// What a worker threw, as the thread that made it is told (MDN's ErrorEvent; `filename`, `lineno`
// and `colno` are not here). Made from the message alone: the thrown object was the worker's.
export class ErrorEvent {
    public constructor(public message: string) {
    }
}

export namespace PrimeHelpers
{
    export const hashPrime = 101;

    export const hashCollisionThreshold = 100;

    const maxPrimeArrayLength = 0x7FFFFFC3;

    const primes = [
        3, 7, 11, 17, 23, 29, 37, 47, 59, 71, 89, 107, 131, 163, 197, 239, 293, 353, 431, 521, 631, 761, 919,
        1103, 1327, 1597, 1931, 2333, 2801, 3371, 4049, 4861, 5839, 7013, 8419, 10103, 12143, 14591,
        17519, 21023, 25229, 30293, 36353, 43627, 52361, 62851, 75431, 90523, 108631, 130363, 156437,
        187751, 225307, 270371, 324449, 389357, 467237, 560689, 672827, 807403, 968897, 1162687, 1395263,
        1674319, 2009191, 2411033, 2893249, 3471899, 4166287, 4999559, 5999471, 7199369
    ];

    function isPrime(candidate: int)
    {
        if ((candidate & 1) != 0)
        {
            const limit = <int>sqrt(candidate);
            for (let divisor = 3; divisor <= limit; divisor += 2)
            {
                if ((candidate % divisor) == 0)
                    return false;
            }

            return true;
        }

        return candidate == 2;
    }

    export function getPrime(min = 1) {
        for (const prime of primes)
        {
            if (prime >= min)
                return prime;
        }

        // Outside of our predefined table. Compute the hard way.
        const maxInt = 2 ** 32 - 1;
        for (let i = min; i < maxInt; i += 2)
        {
            if (isPrime(i) && ((i - 1) % hashPrime != 0))
                return i;
        }

        return min;
    }

    // Returns size of hashtable to grow to.
    export function expandPrime(oldSize: int): int 
    {
        const newSize = 2 * oldSize;

        // Allow the hashtables to grow to maximum possible size (~2G elements) before encountering capacity overflow.
        // Note that this check works even when _items.Length overflowed thanks to the (uint) cast
        if (<uint>newSize > maxPrimeArrayLength && maxPrimeArrayLength > oldSize)
        {
            return maxPrimeArrayLength;
        }

        return getPrime(newSize);
    }    
}

export namespace HashHelpers
{
    export function hashCodeBinary(key: Opaque, size: index): int {
        // Eight bytes a step, each step one multiplication that wraps at 64 bits, and one step for what is left: a
        // step for every four bytes and one for every byte left took twice as long for a key of 30 characters, a third
        // of a Map's lookup (TypeScriptCompiler#2564). (Before that a remainder by `10 ** 9 + 7` was a floating-point
        // division, two for every four bytes.) The size is part of it: what is left is read with bytes read twice.
        let hashValue: u64 = 0xCBF29CE484222325 ^ (<u64>size * 0x9E3779B97F4A7C15);

        const words: Reference<u64> = key;
        const count8 = size >> 3;
        for (let offset = 0; offset < count8; offset++) {
            hashValue = (hashValue ^ Deref(words[offset])) * 0x9E3779B97F4A7C15;
            // (a product only carries upwards)
            hashValue = hashValue ^ (hashValue >> 32);
        }

        const at = count8 << 3;
        const left = size - at;
        if (left > 0) {
            // (unsigned: a `byte` widens with its sign, and four of them are then not one word)
            const bytes: Reference<u8> = key;
            let last: u64;
            if (left >= 4) {
                // the first four and the last four, which may be some of the same
                const end = size - 4;
                const low: u32 = <u32>Deref(bytes[at]) | (<u32>Deref(bytes[at + 1]) << 8) | (<u32>Deref(bytes[at + 2]) << 16)
                    | (<u32>Deref(bytes[at + 3]) << 24);
                const high: u32 = <u32>Deref(bytes[end]) | (<u32>Deref(bytes[end + 1]) << 8) | (<u32>Deref(bytes[end + 2]) << 16)
                    | (<u32>Deref(bytes[end + 3]) << 24);
                last = <u64>low | (<u64>high << 32);
            }
            else {
                // one to three: the first, the middle, the last
                last = (<u64>Deref(bytes[at]) << 16) | (<u64>Deref(bytes[at + (left >> 1)]) << 8) | <u64>Deref(bytes[size - 1]);
            }

            hashValue = (hashValue ^ last) * 0x9E3779B97F4A7C15;
            hashValue = hashValue ^ (hashValue >> 32);
        }

        return <int>hashValue;
    }

    // A string keeps its hash after its text and terminator, at the next multiple of 4 from the text's start, 0 for
    // "not found yet" (TypeScriptCompiler#2564, include/TypeScript/StringHash.h, whose function is hashCodeBinary's)
    export function hashCodeString(key: string): int {
        const length = key.length;
        const text: Reference<int> = Ref(key[0]);
        const kept: Reference<int> = text[(length + 4) >> 2];
        let hashValue = Deref(kept);
        if (hashValue == 0) {
            hashValue = hashCodeBinary(text, length);
            if (hashValue == 0) {
                hashValue = 1;
            }

            Deref(kept) = hashValue;
        }

        return hashValue;
    }

    export function hashCodeAny(key: any): int {
        // the parameter's own slot: a copy of it in a local is a second reference, which -mm=own
        // cannot give an exported function's parameter
        const anyPtr = Deref(<Reference<Opaque>> Ref(key));
        let anyStruct: Reference<[size: index, type: string, data: byte]> = anyPtr;
        return hashCodeBinary(Ref(anyStruct.data), anyStruct.size);
    }
}
