// types: byte, short, ushort, int, uint, long, ulong, char, i8, i16, i32, i64, u8, u16, u32, u64, s8, s16, s32, s64, f16, f32, f64, f128, half, float, double

type IterateResult<T> = { value: T, done: boolean };

interface Iterator<T> {
    next: () => IterateResult<T>;
    // an early exit from a for...of over the iterator (`break`, `return`, a throw) calls it, as in JavaScript
    return?: (value?: T) => IterateResult<T>;
    // (-mm=own: a Generator's, below)
    __close?: () => void;
}

interface ClassIterator<T> {
    next(): IterateResult<T>;
}

// TypeScript's iteration types, as far as a generator here can be one. A generator function returns
// an object with next(), and for...of takes any object with next(), so here an Iterable is such an
// object too (not one with [Symbol.iterator]): `function* g(): Generator<number>`, and a generator
// given to an Iterable<T> or Iterator<T> parameter, work, and so does an array or a string given to an
// Iterable<T>. A returned value of a type other than T is an error. return(value) and throw(e) resume a paused generator finishing (its finally blocks
// run) or throwing at its yield. IteratorResult is an alias, not an interface, so a generator's next()
// matches it.
type IteratorResult<T, TReturn = any> = IterateResult<T>;

interface Iterable<T> {
    next: () => IterateResult<T>;
    // (as an Iterator's, above)
    return?: (value?: T) => IterateResult<T>;
    // (-mm=own: a Generator's, below)
    __close?: () => void;
}

interface IterableIterator<T> {
    next: () => IterateResult<T>;
    // (as an Iterator's, above)
    return?: (value?: T) => IterateResult<T>;
    // (-mm=own: a Generator's, below)
    __close?: () => void;
}

interface Generator<T = unknown, TReturn = any, TNext = any> {
    // next(value) is what the `yield` it resumes evaluates to. Given to an Iterable<T> or an Iterator<T>, whose
    // next() takes none, a Generator is iterated by a generator over its values (the compiler makes it).
    next: (value?: TNext) => IterateResult<T>;
    // a generator declared to return a Generator has them (-mm=own: return() only for a T that owns nothing, a
    // number or a boolean); one declared otherwise, or not at all, is a Generator without them
    return?: (value: T) => IterateResult<T>;
    throw?: (e: any) => IterateResult<T>;
    // -mm=own: finishes it with no value given, what a for...of left early calls (the compiler makes it)
    __close?: () => void;
}

// Promise<T> is T: an async generator's next() gives the result itself
interface AsyncIterator<T> {
    next: () => Promise<IteratorResult<T>>;
    // a `for await` left early calls it, as a for...of does an Iterator's
    return?: (value?: T) => Promise<IteratorResult<T>>;
    // (-mm=own: as a Generator's, awaited)
    __close?: () => Promise<void>;
}

interface AsyncIterable<T> {
    next: () => Promise<IteratorResult<T>>;
    return?: (value?: T) => Promise<IteratorResult<T>>;
    __close?: () => Promise<void>;
}

interface AsyncIterableIterator<T> {
    next: () => Promise<IteratorResult<T>>;
    return?: (value?: T) => Promise<IteratorResult<T>>;
    __close?: () => Promise<void>;
}

interface AsyncGenerator<T = unknown, TReturn = any, TNext = any> {
    next: () => Promise<IteratorResult<T>>;
    return?: (value?: T) => Promise<IteratorResult<T>>;
    __close?: () => Promise<void>;
}

// the types of a method decorator's descriptor: a program that names them compiles. There are no property descriptors at run
// time (see Reflect), and the compiler refuses a decorator function (TypeScriptCompiler#2182, #2220)
interface PropertyDescriptor {
    configurable?: boolean;
    enumerable?: boolean;
    value?: any;
    writable?: boolean;
}

interface TypedPropertyDescriptor<T> {
    configurable?: boolean;
    enumerable?: boolean;
    value?: T;
    writable?: boolean;
}

type time_t = long;