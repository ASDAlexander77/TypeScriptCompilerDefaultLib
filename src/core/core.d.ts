declare type ErrorOptions = { cause?: any };

@owned
declare class Error {
    public message?: string;
    public filename?: string;
    public line?: int;
    constructor(message?: string, filename?: string | ErrorOptions, line?: int);
    public name: string;
    private stackFrames: index[];
    private stackText?: string;
    public cause?: any;
    public toString(): string;
    public get stack(): string;
    public set stack(value: string);
}

@owned
declare class RangeError extends Error {
    constructor(message?: string, filename?: string | ErrorOptions, line?: int);
}

@owned
declare class TypeError extends Error {
    constructor(message?: string, filename?: string | ErrorOptions, line?: int);
}

@owned
declare class SyntaxError extends Error {
    constructor(message?: string, filename?: string | ErrorOptions, line?: int);
}

@owned
declare class URIError extends Error {
    constructor(message?: string, filename?: string | ErrorOptions, line?: int);
}

@owned
declare class ReferenceError extends Error {
    constructor(message?: string, filename?: string | ErrorOptions, line?: int);
}

@owned
declare class EvalError extends Error {
    constructor(message?: string, filename?: string | ErrorOptions, line?: int);
}

@owned
declare class AggregateError extends Error {
    public errors: any[];
    constructor(errors: any[], message?: string, options?: ErrorOptions);
}

@owned
declare class SuppressedError extends Error {
    public error: any;
    public suppressed: any;
    constructor(error: any, suppressed: any, message?: string);
}

@owned
declare class StopError extends Error {
    constructor(message?: string);
}

@owned
declare class ErrorEvent {
    public message: string;
    constructor(message: string);
}

declare namespace PrimeHelpers
{
    declare const hashPrime: int;

    declare const hashCollisionThreshold: int;

    declare function getPrime(min?: int): int;

    declare function expandPrime(oldSize: int): int;
}

declare namespace HashHelpers
{
    declare function hashCodeBinary(key: Opaque, size: index): int;
    
    declare function hashCodeString(key: string): int;

    declare function hashCodeAny(key: any): int;
}