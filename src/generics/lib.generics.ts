type Record<K extends string | number | symbol, T> = { [P in K]: T; };
type PropertyKey = string | number | symbol;
type ArrayLike<T> = readonly T[];
type Partial<T> = { [P in keyof T]?: T[P] | undefined; }
// A class is kept as it is: mapped, it would become an object of its fields, a copy without its methods.
// Nothing is lost - a class's fields are always there, and readonly is only checked when compiling.
// (`extends abstract new` is true of a class itself in tslang, not only of its constructor.)
type Required<T> = T extends abstract new (...args: any) => any ? T : { [P in keyof T]-?: T[P]; }
type Readonly<T> = T extends abstract new (...args: any) => any ? T : { readonly [P in keyof T]: T[P]; }
type Pick<T, K extends keyof T> = { [P in K]: T[P]; }
type Exclude<T, U> = T extends U ? never : T;
type Extract<T, U> = T extends U ? T : never;
type Omit<T, K extends string | number | symbol> = Pick<T, Exclude<keyof T, K>>;
type NonNullable<T> = T & {};
// a Map and a Set seen without their writes: the same objects
type ReadonlyMap<K, V> = Map<K, V>;
type ReadonlySet<T> = Set<T>;
type Parameters<T extends (...args: any) => any> = T extends (...args: infer P) => any ? P : never;
type ReturnType<T extends (...args: any) => any> = T extends (...args: any) => infer R ? R : any;
type ConstructorParameters<T extends abstract new (...args: any) => any> = T extends abstract new (...args: infer P) => any ? P : never;
type InstanceType<T extends abstract new (...args: any) => any> = T extends abstract new (...args: any) => infer R ? R : any;
type ThisParameterType<T> = T extends (this: infer U, ...args: never) => any ? U : unknown
type OmitThisParameterType<T> = T extends (this: never, ...args: infer A) => infer R ? (...args: A) => R : T;

type ThisType<T> = T;

// The options toLocaleString takes (Intl's number and date-time options, the ones in common use).
// Taken so such calls compile; there is no locale data to apply them with.
interface ToLocaleStringOptions {
    localeMatcher?: string;
    style?: string;
    currency?: string;
    currencyDisplay?: string;
    unit?: string;
    useGrouping?: boolean;
    minimumIntegerDigits?: number;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    timeZone?: string;
    hour12?: boolean;
}

function __is<V extends T, T>(t: T): t is V {
    return true;
}

// Route through the native wrapper 'std_this_thread_sleep_for' (milliseconds). Defining the body
// here (instead of a `declare function sleep` in lib.d.ts) keeps user code from
// emitting a bare external `@sleep`, which the JIT would otherwise bind to
// glibc's seconds-based sleep(3) -> sleep(1000) hangs for ~16 minutes.
// Me:
// we need to make it generic to prevent multiple declaration of the same reference name
function sleep<T = u32>(milliseconds: T): void {
    std_this_thread_sleep_for(milliseconds);
    tslang_stop_end_wait();
}

// what tslang_stop_end_wait calls
function __throw_stop_error<T = int>(): void {
    throw new StopError();
}

function __is_any<V extends never>(t: V): t is V {
    return true;
}

// `__fits<string, __KnownType<T>>("")`: false of a T that is `any`, so that the branch is not made for it
type __KnownType<T> = symbol extends T ? number : string;
// `__fits<string, __UndefinedType<V>>("")`: true of a V that is `undefined` itself (not a union with it)
type __UndefinedType<V> = [V] extends [undefined] ? string : number;
// `__fits<string, __GivenUndefinedAccumulator<V, T>>("")`: true of an accumulator V that may be undefined where the
// elements T may not: only `reduce<V>(f, initial)` makes one, so an initial value was given, if undefined
// (TypeScriptCompiler#1985)
type __GivenUndefinedAccumulator<V, T> = [V] extends [NonNullable<V>] ? number : ([T] extends [NonNullable<T>] ? string : number);
// `__fits<string, __AnArray<T>>("")`: true of an array
type __AnArray<T> = T extends any[] ? string : number;
// `__fits<string, __JsonAsEmpty<T>>("")`: true of a Map, Set, WeakMap or WeakSet, written by JSON.stringify as {}
type __JsonAsEmpty<T> = T extends { _jsonAsEmpty(): boolean } ? string : number;
// `__fits<string, __JsonHasFields<T>>("")`: true of a T that is not one of those, nor a union of them only
type __JsonHasFields<T> = T extends { _jsonAsEmpty(): boolean } ? number : string;
// `__fits<string, __JsonAsEmptyOrNot<T>>("")`: true of a union of one of those and of other types (TypeScriptCompiler#2266)
type __JsonAsEmptyOrNot<T> = string extends __JsonAsEmpty<T> ? (number extends __JsonAsEmpty<T> ? string : number) : number;
// `__fits<string, __UntypedObject<T>>("")`: true of a T that is `object`, or `object | null`: what it holds is known at run
// time only, as an `any`'s (TypeScriptCompiler#2641)
type __UntypedObject<T> = T extends { __noObjectHasThis(): any } ? string : number;
// `__fits<string, __ToJSONOrNot<T>>("")`: true of a union of an object with a toJSON() of its own and of other objects, `Date | Circle`:
// which of them it holds is asked at run time (TypeScriptCompiler#3084)
type __ToJSONMark<T> = T extends string | number | boolean | null | undefined | any[] ? never : (T extends { toJSON(): any } ? string : number);
type __ToJSONOrNot<T> = string extends __ToJSONMark<T> ? (number extends __ToJSONMark<T> ? string : number) : number;
// `__fits<string, __KnownToJson<T>>("")`: true of a T that is neither such a union, nor `any`, nor `object`
type __KnownToJson<T> = string extends __JsonAsEmptyOrNot<T> ? number
    : (string extends __UntypedObject<T> ? number : (string extends __ToJSONOrNot<T> ? number : __KnownType<T>));
// `__fits<string, __TakesUndefined<T>>("")`: true of a T with undefined in it (TypeScriptCompiler#2276)
type __TakesUndefined<T> = undefined extends T ? string : number;
type __FunctionMark<T> = T extends (...args: any[]) => any ? string : number;
// `__fits<string, __HoldsFunction<T>>("")`: true of a function, or of a union with one in it (TypeScriptCompiler#2283)
type __HoldsFunction<T> = string extends __FunctionMark<T> ? string : number;
type __TypeMark<T, W> = T extends W ? string : number;
// `__fits<string, __HoldsType<T, W>>("")`: true of a W, or of a union with one in it
type __HoldsType<T, W> = string extends __TypeMark<T, W> ? string : number;
// what of a union JSON.stringify walks by its fields: its objects (T itself when it is one)
type __ObjectMember<T> = T extends string | number | boolean | null | undefined | any[] ? never : T;
type __ArrayMember<T> = T extends any[] ? string : number;
type __ObjectMemberMark<T> = T extends string | number | boolean | null | undefined | any[] ? number : string;
// `__fits<string, __HoldsNoArray<T>>("")`: true of a T that is no array, nor a union with one in it
type __HoldsNoArray<T> = string extends __ArrayMember<T> ? number : string;
// ...true of a union of an array and an object
type __HoldsArrayAndObject<T> = string extends __ArrayMember<T> ? (string extends __ObjectMemberMark<T> ? string : number) : number;
// `__fits<string, __HasToJSON<T>>("")`: true of an object with a toJSON() of its own
type __HasToJSON<T> = T extends { toJSON(): any } ? string : number;
// `__fits<string, __MayBeNumeric<T>>("")`: true of a T that is a number or an integer, or a union with one in it - so
// that a branch for numbers is not made for an array of objects, nor for an accumulator that is not a number (under
// -mm=own its `<any>` of an element is refused, TypeScriptCompiler#2040)
type __MayBeNumeric<T> = T extends number | int | s8 | s16 | s32 | s64 | i8 | i16 | i32 | i64 | u8 | u16 | u32 | u64 | f32 | f64 | index ? string : number;
function __fits<V extends T, T>(t: V): t is V {
    return true;
}

// reduce and reduceRight from a value the accumulator owns: the functions' own `initial?: V` is an optional, which
// -mm=own could not prove who owns once the loop gives the accumulator another value (TypeScriptCompiler#2070)
function __reduceFrom<T, V>(source: T[], func: (v: V, t: T, i: number, array: T[]) => V, initial: V): V {
    let result = initial;
    for (let i = 0; i in source; i++) result = func(result, source[i], i, source);
    return result;
}

function __reduceRightFrom<T, V>(source: T[], func: (v: V, t: T, i: number, array: T[]) => V, initial: V): V {
    let result = initial;
    for (let i = source.length - 1; i in source; i--) result = func(result, source[i], i, source);
    return result;
}

// What toSpliced gives, for T[] and Array<T> alike: a copy of `source` with `deleteCount` elements at
// `start` replaced by `items`. A negative start counts from the end; both are clamped into range.
// The items are moved in (their caller gives them up, as push's do); the rest are shared, as slice's.
function __toSpliced<T>(source: T[], start: int, deleteCount: int, items: T[]): T[] {
    const length = source.length;
    if (start < 0) {
        start = start + length < 0 ? 0 : start + length;
    } else if (start > length) {
        start = length;
    }

    let count = deleteCount;
    if (count < 0) {
        count = 0;
    } else if (count > length - start) {
        count = length - start;
    }

    const result: T[] = [];
    for (let i = 0; i < start; i++) result.push(source[i]);
    __moveAll(items, result);
    for (let i = start + count; i < length; i++) result.push(source[i]);
    return result;
}

// The elements [from, to) of `a` in reverse order, by exchanges, which move nothing: through a
// local, under -mm=own an object element would have two owners (see __Array.reverse).
function __reverseRange<T>(a: T[], from: int, to: int): void {
    let i = from;
    let j = to - 1;
    while (i < j) {
        [a[i], a[j]] = [a[j], a[i]];
        i++;
        j--;
    }
}

// Every element of `source` moved onto the end of `target`, in order; `source` is left empty.
// Reversed once so each comes off the end: a shift for each one moved all the rest down every
// time, which made n elements cost n * n.
function __moveAll<T>(source: T[], target: T[]): void {
    __reverseRange(source, 0, source.length);
    while (source.length > 0) target.push(source.pop());
}

namespace __Array {
    // a negative index counts from the end; undefined where there is no element
    function at<T>(this: T[], index: int): T | undefined {
        const i = index < 0 ? index + this.length : index;
        if (i < 0 || i >= this.length) {
            return undefined;
        }

        return this[i];
    }

    @sharesElements
    function copyWithin<T>(this: T[], target: int, start: int, end = this.length) {

        if (target < 0) {
            if (-this.length <= target) {
                target = target + this.length;
            } else if (target < -this.length) {
                target = 0;
            }
        } else if (target >= this.length) {
            return this;
        }

        if (start < 0) {
            if (-this.length <= start) {
                start = start + this.length;
            } else if (start < -this.length) {
                start = 0;
            }
        } else if (start >= this.length) {
            return this;
        }

        if (end < 0) {
            if (-this.length <= end) {
                end = end + this.length;
            } else if (end < -this.length) {
                end = 0;
            }
        } else if (end >= this.length) {
            end = this.length;
        }

        // element by element, not memmove: under rc an element may own what it holds, and an
        // assignment is what takes a reference to the copy and gives up the one overwritten.
        // Backwards when the ranges overlap that way, as memmove would.
        let count = end - start;
        if (count > this.length - target) count = this.length - target;
        if (target > start) {
            for (let i = count - 1; i >= 0; i--) this[target + i] = this[start + i];
        } else {
            for (let i = 0; i < count; i++) this[target + i] = this[start + i];
        }

        return this;
    }

    // The array methods are free generic functions, built only when called. As methods of a
    // generic class, a signature that mentions T[][] (concat, flat) would make building
    // Array<T> build Array<T[]>, then Array<T[][]>, ... without end.
    @sharesElements
    function concat<T>(this: T[], ...other: T[][]) {
        let count = this.length;
        for (const item of other)
            count += item.length;
        let newArray: T[] = [];
        newArray.length = count;
        // element by element, not memcpy: under rc an element may own what it holds, and the new
        // array's store is what takes the reference its release will give back
        // (each part counted from 0 against its own length, read once: see slice, #204)
        const own: int = this.length;
        for (let k = 0; k < own; k++) newArray[k] = this[k];
        let index: int = own;
        for (const item of other) {
            const size: int = item.length;
            for (let k = 0; k < size; k++) newArray[index + k] = item[k];
            index += size;
        }

        return newArray;
    }

    @sharesElements
    function* entries<T>(this: T[]) {
        for (let i = 0; i in this; i++) {
            // under -mm=own the element is read into the state before the yield: a tuple made from
            // a borrow of it in the yield itself is not one own can follow yet
            const v = this[i];
            // (the pair by its type: of an array of arrays, `[i, v]` is an array of numbers and arrays,
            // TypeScriptCompiler#2224)
            yield <[typeof i, T]>[i, v];
        }
    }

    function toString<T>(this: T[]) {
        return this.join();
    }

    // the elements' text joined by ",". The locale and its options are taken, as JavaScript takes
    // them, but not applied: there is no locale data, so it is the text toString gives.
    function toLocaleString<T>(this: T[], locales?: string | string[], options?: ToLocaleStringOptions) {
        return this.join();
    }

    // A callback takes the element and its index, as JavaScript gives them; one that takes the element only
    // is given as one taking both (the compiler's fewer-parameters thunk).
    function every<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean) {
        for (let i = 0; i < this.length; i++) if (!func(this[i], i, this)) return false;
        return true;
    }

    // Fills the array itself and gives it back, as JavaScript does: it used to fill a copy and leave
    // the array as it was.
    @sharesElements
    function fill<T>(this: T[], value: T, start = 0, end = this.length) {
        if (start < 0) {
            if (-this.length <= start) {
                start = start + this.length;
            } else if (start < -this.length) {
                start = 0;
            }
        } else if (start >= this.length) {
            return this;
        }

        if (end < 0) {
            if (-this.length <= end) {
                end = end + this.length;
            } else if (end < -this.length) {
                end = 0;
            }
        } else if (end >= this.length) {
            end = this.length;
        }

        // Both ends are inside the array by now; said again, next to the loop, so that the compiler sees it: the
        // loop then has no growth check and no negative-index test, and is a vector loop (#217). Counted from 0
        // with `first + k` (as slice, #204) it kept both once inlined into a call with the default ends.
        const from: int = start < 0 ? 0 : start;
        const until: int = end > this.length ? this.length : end;
        for (let i = from; i < until; i++)
            this[i] = value;

        return this;
    }

    @sharesElements
    function filter<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean) {
        let result: T[] = [];
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) result.push(this[i]);
        return result;
    }

    @sharesElements
    function* filter2<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean) {
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) yield this[i];
    }

    function find<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean): T | undefined {
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) return this[i];
        return undefined;
    }

    function findIndex<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean) {
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) return i;
        return -1;
    }

    // undefined when there is none, as find gives: it gave -1, which is findLastIndex's answer
    function findLast<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean): T | undefined {
        for (let i = this.length - 1; i >= 0; i--) if (func(this[i], i, this)) return this[i];
        return undefined;
    }

    function findLastIndex<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean) {
        for (let i = this.length - 1; i >= 0; i--) {
            const v = this[i];
            if (func(v, i, this)) return i;
        }

        return -1;
    }

    function forEach<T>(this: T[], func: (v: T, i: number, array: T[]) => void) {
        for (let i = 0; i < this.length; i++) func(this[i], i, this);
    }

    function includes<T>(this: T[], searchElement: T, fromIndex = 0) {
        if (fromIndex < 0) {
            if (-this.length <= fromIndex) {
                fromIndex = fromIndex + this.length;
            } else if (fromIndex < -this.length) {
                fromIndex = 0;
            }
        } else if (fromIndex >= this.length) {
            return false;
        }

        if (fromIndex < 0)
            fromIndex = 0;

        // SameValueZero, as in JavaScript: NaN is found, where indexOf does not find it (TypeScriptCompiler#1841)
        if (typeof searchElement == "number" && searchElement != searchElement) {
            for (let i = fromIndex; i in this; i++) {
                const v = this[i];
                if (v != v) return true;
            }

            return false;
        }

        for (let i = fromIndex; i in this; i++) {
            if (searchElement === this[i]) return true;
        }

        return false;
    }

    function indexOf<T>(this: T[], searchElement: T, fromIndex = 0) {
        if (fromIndex < 0) {
            if (-this.length <= fromIndex) {
                fromIndex = fromIndex + this.length;
            } else if (fromIndex < -this.length) {
                fromIndex = 0;
            }
        } else if (fromIndex >= this.length) {
            return -1;
        }

        if (fromIndex < 0)
            fromIndex = 0;

        for (let i = fromIndex; i in this; i++) {
            if (searchElement === this[i]) return i;
        }

        return -1;
    }

    // Each element's text, the separator between two, appended to one result: an append to a local string writes into
    // its buffer, which grows by doubling. (#206: a string was made of every element with its separator, kept in an
    // array, and all of them measured and copied again at the end.) The separator is due by the index, not by what the
    // result holds: a leading "" keeps its separator.
    function join<T>(this: T[], separator = ",") {
        let result = "";
        const length: int = this.length;
        for (let i = 0; i < length; i++) {
            if (i > 0) result += separator;
            // a function's text, settled by the element's type first: an array of functions - a Map's value, whose
            // toString joins it - did not compile, the branches below cast it to a string (TypeScriptCompiler#1828)
            if (typeof this[i] == "function") {
                result += __elementText(this[i]);
            // an element that is null or undefined is "" (TypeScriptCompiler#1674)
            } else if (this[i] == null) {
            } else if (typeof this[i] == "class") {
                result += __elementText(this[i]);
            } else {
                result += this[i];
            }
        }

        return result;
    }

    function* keys<T>(this: T[]) {
        for (let i = 0; i in this; i++) {
            yield i;
        }
    }

    // The search goes backwards from `fromIndex`. As in JavaScript, one at or past the end starts at
    // the last element (it gave -1), a negative one counts from the end, and one before the start
    // finds nothing (it searched element 0).
    function lastIndexOf<T>(this: T[], searchElement: T, fromIndex = this.length - 1) {
        const length: int = this.length;
        let from: int = <int>fromIndex;
        if (from < 0) {
            from = from + length;
        } else if (from >= length) {
            from = length - 1;
        }

        for (let i = from; i >= 0; i--) {
            if (searchElement === this[i]) return i;
        }

        return -1;
    }

    function map<T, V>(this: T[], func: (v: T, i: number, array: T[]) => V) {
        let result: V[] = [];
        result.length = this.length;
        for (let i = 0; i in this; i++) result[i] = func(this[i], i, this);
        return result;
    }

    // -mm=own: with no initial value the accumulator starts as an element, which has an owner: it
    // starts from a copy of it instead (@copies), when the elements are values, strings or arrays of values
    @copies
    // the callback is given the element's index too, as in JavaScript (`(acc, x, i) => ...`, GitHub #1144)
    function reduce<T, V = T>(this: T[], func: (v: V, t: T, i: number, array: T[]) => V, initial?: V): V {
        // an accumulator of `undefined` itself - a promise of nothing (`await xs.reduce(async (p, x) => { await p; ... },
        // Promise.resolve())`) - is one given: the function is called for every element, from the first (it was started
        // from the first element as if none had been given, TypeScriptCompiler#1949)
        if (__fits<string, __UndefinedType<V>>("")) {
            let given = <V>initial;
            for (let i = 0; i in this; i++) given = func(given, this[i], i, this);
            return given;
        }

        // (first, and out of the function: -mm=own then sees the value moved to the accumulator)
        if (initial !== undefined) {
            return __reduceFrom<T, V>(this, func, <V>initial);
        }

        if (!__fits<string, __GivenUndefinedAccumulator<V, T>>("")) {
            if (this.length <= 0) {
                // as in JavaScript: there is no first value to start from
                throw new TypeError("Reduce of empty array with no initial value");
            }

            if (__fits<T, V>(this[0])) {
                if (__MEMORY_MODEL__ == "own" && typeof this[0] == "class") {
                    // -mm=own: a class instance the array owns can't be the accumulator, and it is not copied: the compiler
                    // says so where no initial value is given (TypeScriptCompiler#2022); an `undefined` given comes here
                    throw new TypeError("-mm=own: reduce of objects with no initial value");
                } else if (__MEMORY_MODEL__ == "own" && typeof this[0] == "object") {
                    // (an array is copied; an object of an object type is not)
                    if (__fits<string, __AnArray<T>>("")) {
                        let result = <V>this[0];
                        for (let i = 1; i in this; i++) result = func(result, this[i], i, this);
                        return result;
                    }

                    throw new TypeError("-mm=own: reduce of objects with no initial value");
                } else {
                    let result = <V>this[0];
                    for (let i = 1; i in this; i++) result = func(result, this[i], i, this);
                    return result;
                }
            }
            else if (__fits<string, __MayBeNumeric<T>>("")) {
                // (one `__fits` an `if`: of two joined by `&&` the branch is made all the same)
                if (__fits<string, __MayBeNumeric<V>>("")) {
                    if (typeof this[0] == "number") {
                        // integers given to a function of numbers (`[1, 2].reduce(add)`, TypeScriptCompiler#1712)
                        let result = <V><any>this[0];
                        for (let i = 1; i in this; i++) result = func(result, this[i], i, this);
                        return result;
                    }
                }
            }

            // an `undefined` given as the first value, of an accumulator that may be undefined (`xs.reduce<T | undefined>(f,
            // undefined)` of strings): from it, as JavaScript starts from the value given (TypeScriptCompiler#1879; the
            // function returned nothing)
        }

        return __reduceFrom<T, V>(this, func, <V>undefined);
    }

    // -mm=own: with no initial value the accumulator starts as an element, which has an owner: it
    // starts from a copy of it instead (@copies), when the elements are values, strings or arrays of values
    @copies
    function reduceRight<T, V = T>(this: T[], func: (v: V, t: T, i: number, array: T[]) => V, initial?: V): V {
        // (first, and out of the function: -mm=own then sees the value moved to the accumulator)
        if (initial !== undefined) {
            return __reduceRightFrom<T, V>(this, func, <V>initial);
        }

        if (!__fits<string, __GivenUndefinedAccumulator<V, T>>("")) {
            if (this.length <= 0) {
                // as in JavaScript: there is no first value to start from
                throw new TypeError("Reduce of empty array with no initial value");
            }

            if (__fits<T, V>(this[0])) {
                if (__MEMORY_MODEL__ == "own" && typeof this[0] == "class") {
                    // (as reduce's)
                    throw new TypeError("-mm=own: reduceRight of objects with no initial value");
                } else if (__MEMORY_MODEL__ == "own" && typeof this[0] == "object") {
                    // (an array is copied; an object of an object type is not)
                    if (__fits<string, __AnArray<T>>("")) {
                        let result = <V>this[this.length - 1];
                        for (let i = this.length - 2; i in this; i--) result = func(result, this[i], i, this);
                        return result;
                    }

                    throw new TypeError("-mm=own: reduceRight of objects with no initial value");
                } else {
                    let result = <V>this[this.length - 1];
                    for (let i = this.length - 2; i in this; i--) result = func(result, this[i], i, this);
                    return result;
                }
            }
            else if (__fits<string, __MayBeNumeric<T>>("")) {
                if (__fits<string, __MayBeNumeric<V>>("")) {
                    if (typeof this[0] == "number") {
                        let result = <V><any>this[this.length - 1];
                        for (let i = this.length - 2; i in this; i--) result = func(result, this[i], i, this);
                        return result;
                    }
                }
            }

            // (as reduce)
        }

        return __reduceRightFrom<T, V>(this, func, <V>undefined);
    }

    function reverse<T>(this: T[]) {
        const shift = this.length - 1;
        const size = this.length >> 1;
        for (let i = 0; i < size; i++) {
            // an exchange of the two elements, which moves nothing: through a local, under -mm=own
            // an object element would have two owners
            [this[i], this[shift - i]] = [this[shift - i], this[i]];
        }

        return this;
    }

    @sharesElements
    function slice<T>(this: T[], start = 0, end = this.length) {
        if (start < 0) {
            if (-this.length <= start) {
                start = start + this.length;
            } else if (start < -this.length) {
                start = 0;
            }
        } else if (start >= this.length) {
            return <T[]>[];
        }

        if (end < 0) {
            if (-this.length <= end) {
                end = end + this.length;
            } else if (end < -this.length) {
                end = 0;
            }
        } else if (end >= this.length) {
            end = this.length;
        }

        let newArray: T[] = [];
        if (end <= start) {
            return newArray;
        }

        // element by element, not memcpy (see concat). Counted from 0 against the count the length was just set to:
        // with `newArray[i - start]` for i from start the index could be negative as far as the optimizer knew, and
        // the range check, the growth check and the reload of the data stayed in the loop (#204)
        const count: int = end - start;
        const first: int = start;
        newArray.length = count;
        for (let k = 0; k < count; k++) newArray[k] = this[first + k];
        return newArray;
    }

    function some<T>(this: T[], func: (v: T, i: number, array: T[]) => boolean) {
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) return true;
        return false;
    }

    // The comparison is a parameter the sort only calls, never one it assigns: under -mm=own what a
    // callback may release is known from the functions given for it, and a parameter assigned a
    // default is one nothing knows - so a call of it with two elements would be a use of them after
    // it may release them.
    //
    // The comparison returns a number, as in JavaScript: its sign orders the two, and a fraction
    // (b - a of 0.3 and 0.2) is not 0. An int comparison is taken too, its result a number.
    //
    // A merge sort of the elements' positions, then the elements exchanged into that order: about
    // n log n comparisons where a selection sort made n * n, and stable, as JavaScript's sort is.
    // The elements themselves only ever change places (an exchange, as in reverse).
    // Of the first `len` elements.
    function mergeSort<T>(a: T[], len: int, compare: (value1: T, value2: T) => number) {
        let order: int[] = [];
        order.length = len;
        let merged: int[] = [];
        merged.length = len;
        for (let i = 0; i < len; i++) order[i] = i;

        // runs of `width` positions, each in order, merged two by two
        for (let width = 1; width < len; width *= 2) {
            for (let lo = 0; lo < len; lo += 2 * width) {
                let mid = lo + width;
                if (mid > len) mid = len;
                let hi = mid + width;
                if (hi > len) hi = len;

                let i = lo;
                let j = mid;
                let k = lo;
                while (i < mid && j < hi) {
                    // the right one goes first only when the left one is greater: equal elements
                    // keep the order they came in
                    if (compare(a[order[i]], a[order[j]]) > 0) {
                        merged[k] = order[j];
                        j++;
                    } else {
                        merged[k] = order[i];
                        i++;
                    }

                    k++;
                }

                while (i < mid) {
                    merged[k] = order[i];
                    i++;
                    k++;
                }

                while (j < hi) {
                    merged[k] = order[j];
                    j++;
                    k++;
                }
            }

            for (let i = 0; i < len; i++) order[i] = merged[i];
        }

        placeInOrder(a, order);
    }

    // order[i] is where the element that belongs at i is now: each cycle of positions is walked once, an exchange
    // putting one element in its place
    function placeInOrder<T>(a: T[], order: int[]) {
        const len: int = order.length;
        for (let i = 0; i < len; i++) {
            let current = i;
            while (order[current] != i) {
                const next = order[current];
                [a[current], a[next]] = [a[next], a[current]];
                order[current] = current;
                current = next;
            }

            order[current] = current;
        }
    }

    // by the texts of the elements, each made once: made in the comparison, they were made again for every one of
    // the n log n (#234)
    function sortByText<T>(a: T[], len: int) {
        const texts: string[] = [];
        const order: int[] = [];
        for (let i: int = 0; i < len; i++) {
            const element = a[i];
            // (functions have no text to order them by here: an `Array<() => void>` failed to compile)
            if (typeof element == "function") {
                texts.push("");
            } else {
                texts.push("" + element);
            }

            order.push(i);
        }

        mergeSort(order, len, (x: int, y: int) => texts[x] > texts[y] ? 1 : texts[x] < texts[y] ? -1 : 0);
        placeInOrder(a, order);
    }

    // the undefined elements to the end, the others in the order they came: how many those are
    function undefinedLast<T>(a: T[]): int {
        const len: int = a.length;
        let count: int = 0;
        for (let i: int = 0; i < len; i++) {
            if (a[i] === undefined) continue;
            if (i != count) [a[count], a[i]] = [a[i], a[count]];
            count++;
        }

        return count;
    }

    // a null sorts by its text, "null", which a read of it as a string does not have
    function hasNull<T>(a: T[], len: int): boolean {
        for (let i: int = 0; i < len; i++) if (a[i] === null) return true;
        return false;
    }

    function sort<T>(this: T[], callbackfn?: (value1: T, value2: T) => number): T[] {
        if (this.length <= 0) {
            return this;
        }

        // (as in JavaScript: the comparison is not given them either, #236)
        const len: int = undefinedLast(this);
        if (callbackfn) {
            mergeSort(this, len, callbackfn);
        } else if (typeof this[0] == "function" || (typeof this[0] == "string" && !hasNull(this, len))) {
            mergeSort(this, len, (a: T, b: T) => {
                // functions have no text to order them by here: they keep their order (an `Array<() => void>`
                // failed to compile, TypeScriptCompiler#1856)
                if (typeof a == "function") {
                    return 0;
                } else {
                    const sa = <string>a;
                    const sb = <string>b;
                    // (`<` and `>` of the same texts are one comparison; `==` is one of its own, TypeScriptCompiler#2465)
                    return sa > sb ? 1 : sa < sb ? -1 : 0;
                }
            });
        } else {
            sortByText(this, len);
        }

        return this;
    }

    // the iterator borrows the array, as values() does: under -mm=own the result may not outlive it
    // (and shares the elements as it does: refused where the program asks for it, TypeScriptCompiler#2433)
    @borrows("this")
    @sharesElements
    function iterator<T>(this: T[]) {
        return this.values();
    }

    @sharesElements
    function toReversed<T>(this: T[]) {
        let newArray = this.slice();
        newArray.reverse();
        return newArray;
    }

    @sharesElements
    function toSorted<T>(this: T[], callbackfn?: (value1: T, value2: T) => number): T[] {
        let newArray = this.slice();
        newArray.sort(callbackfn);
        return newArray;
    }

    @sharesElements
    function* values<T>(this: T[]) {
        for (const v of this) {
            yield v;
        }
    }

    @sharesElements
    function _with<T>(this: T[], index: int, value: T) {
        if (index < 0) {
            if (-this.length <= index) {
                index = index + this.length;
            }
        }

        if (index < 0 || index >= this.length) {
            throw new RangeError();
        }

        let newArray = this.slice();
        newArray[index] = value;
        return newArray;
    }

    // One level of nesting taken away: [[1, 2], [3]].flat() is [1, 2, 3], and an element that is no array is kept,
    // [1, [2, 3]].flat() (TypeScriptCompiler#1670). Only one level: a depth would make the result's type depend on a
    // number.
    @sharesElements("inner")
    // one level; with a depth (`flat(Infinity)`, `flat(2)`) that many, each element boxed: what an element of a deeper
    // array is depends on the value (TypeScriptCompiler#1823)
    function flat<T, D = undefined>(this: T[], depth?: D): D extends undefined ? (T extends (infer I)[] ? I : T)[] : any[] {
        if (typeof depth == "undefined") {
            const result: (T extends (infer I)[] ? I : T)[] = [];
            for (const inner of this) {
                if (Array.isArray(inner)) {
                    for (const v of inner) result.push(v);
                } else {
                    result.push(inner);
                }
            }

            return result;
        } else if (__MEMORY_MODEL__ == "own") {
            // (-mm=own: the elements would be boxed into a second holder, which own does not prove; this branch is
            // compiled for the one-level form too)
            throw new TypeError("flat with a depth is not supported under -mm=own");
        } else {
            const result: any[] = [];
            for (const inner of this) {
                __flatInto(result, inner, <number>depth);
            }

            // (through any: this branch is compiled for the one-level form too, whose result is no any[])
            return <any>result;
        }
    }

    // map, then flat: each element becomes the elements of the array `func` gives for it. It shares those, V, not its
    // own elements T (-mm=own: an array of arrays to numbers is no second owner of the arrays, TypeScriptCompiler#2083)
    @sharesElements("V")
    function flatMap<T, V>(this: T[], func: (v: T, i: number, array: T[]) => V[]): V[] {
        const result: V[] = [];
        for (let i = 0; i < this.length; i++) {
            // read, as flat reads: func may give an array it holds on to (the same one for every
            // element, a row of a table), so nothing is moved out of it
            const mapped = func(this[i], i, this);
            for (const v of mapped) result.push(v);
        }

        return result;
    }

    // splice on a copy: the array itself stays as it is. Without deleteCount every element from
    // `start` on goes.
    @sharesElements
    function toSpliced<T>(this: T[], start: int, deleteCount?: int, ...items: T[]): T[] {
        return __toSpliced(this, start, deleteCount === undefined ? this.length : deleteCount, items);
    }
}

// -mm=own: the array owns its elements. push, unshift and splice take what they are given (their
// callers give it up) and splice and shift give back what they remove; an element read is a borrow.
class Array<T> {

    // protected: TypedArray takes a reference to an element of it for Atomics
    constructor(protected data: T[] = []) {
    }

    constructor(count: int = 0) {
        this.data = [];
        this.data.length = count;
    }

    // (`new Array<number>(n)` of a number n: n of them, as JavaScript has it, not one that is n, TypeScriptCompiler#1761)
    constructor(...args: T[]) {
        if (typeof args[0] == "number") {
            if (args.length == 1) {
                this.data = [];
                this.data.length = <int>args[0];
            } else {
                this.data = args;
            }
        } else {
            this.data = args;
        }
    }

    public [index: int]: T;

    public get(index: int): T {
        return this.data[index];
    }

    public set(index: int, value: T) {
        this.data[index] = value;
    }

    // each element is moved out of `args`, not read: -mm=own then keeps them, and the callers give
    // them up
    public push(...args: T[]): int {
        __moveAll(args, this.data);
        return this.data.length;
    }

    public pop(): T {
        return this.data.pop();
    }

    public shift(): T {
        return this.data.shift();
    }

    // A few go in one at a time, each a single move of the elements already there. Many are moved
    // onto the end, and the two parts then change places: one pass over the elements, by exchanges,
    // which costs about what eight of those moves do.
    public unshift(...args: T[]): int {
        if (args.length < 8) {
            while (args.length > 0)
                this.data.unshift(args.pop());
            return this.data.length;
        }

        const before: int = this.data.length;
        __moveAll(args, this.data);
        const after: int = this.data.length;
        if (before > 0 && after > before) {
            __reverseRange(this.data, 0, before);
            __reverseRange(this.data, before, after);
            __reverseRange(this.data, 0, after);
        }

        return after;
    }

    // Removes `deleteCount` elements at `start` (all of them to the end when it is left out),
    // inserts `items` there, and returns the removed ones. A negative start counts from the end.
    public splice(start: int, deleteCount?: int, ...items: T[]): T[] {
        const length = this.data.length;
        if (start < 0) {
            start = start + length < 0 ? 0 : start + length;
        } else if (start > length) {
            start = length;
        }

        let count = deleteCount === undefined ? length - start : deleteCount;
        if (count < 0) {
            count = 0;
        } else if (count > length - start) {
            count = length - start;
        }

        // the built-in splice gives back the removed elements, which the array no longer owns
        const removed = this.data.splice(start, count);
        const from: int = start;
        const kept: int = this.data.length;

        // a few items go in one at a time, as in unshift
        if (items.length < 8) {
            for (let i = 0; items.length > 0; i++)
                this.data.splice(start + i, 0, items.shift());
            return removed;
        }

        // many go on at the end, then change places with what followed `start`
        __moveAll(items, this.data);
        const total: int = this.data.length;
        if (total > kept && kept > from) {
            __reverseRange(this.data, from, kept);
            __reverseRange(this.data, kept, total);
            __reverseRange(this.data, from, total);
        }

        return removed;
    }

    public get length() {
        return this.data.length;
    }

    public set length(val: int) {
        this.data.length = val;
    }

    public at(index: int) {
        return this[index < 0 ? index + this.length : index];
    }

    @sharesElements
    public copyWithin(target: int, start: int, end = this.length) {
        return this.data.copyWithin(target, start, end);
    }

    // not `this.data.concat(...other)`: under -mm=own the spread would move other's arrays into a new one
    @sharesElements
    public concat(...other: T[][]) {
        let result = this.data.slice();
        for (const item of other) {
            for (const v of item) result.push(v);
        }

        return result;
    }

    // the iterators borrow the array, as T[]'s do: under -mm=own they may not outlive it
    @borrows("this")
    @sharesElements
    public entries() {
        return this.data.entries();
    }

    public toString() {
        return this.join();
    }

    public every(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.every(func);
    }

    @sharesElements
    public fill(value: T, start = 0, end = this.length) {
        return this.data.fill(value, start, end);
    }

    @sharesElements
    public filter(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.filter(func);
    }

    @borrows("this", "func")
    @sharesElements
    public filter2(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.filter2(func);
    }

    public find(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.find(func);
    }

    public findIndex(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.findIndex(func);
    }

    public findLast(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.findLast(func);
    }

    public findLastIndex(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.findLastIndex(func);
    }

    public forEach(func: (v: T, i: number, array: T[]) => void) {
        this.data.forEach(func);
    }

    public includes(searchElement: T, fromIndex = 0) {
        return this.data.includes(searchElement, fromIndex);
    }

    public indexOf(searchElement: T, fromIndex = 0) {
        return this.data.indexOf(searchElement, fromIndex);
    }

    public join(separator = ",") {
        return this.data.join(separator);
    }

    @borrows("this")
    public keys() {
        return this.data.keys();
    }

    public lastIndexOf(searchElement: T, fromIndex = this.length - 1) {
        return this.data.lastIndexOf(searchElement, fromIndex);
    }

    public map<V>(func: (v: T, i: number, array: T[]) => V) {
        return this.data.map<V>(func);
    }

    public reduce<V = T>(func: (v: V, t: T, i: number) => V, initial?: V) {
        return this.data.reduce<V>(func, initial);
    }

    public reduceRight<V = T>(func: (v: V, t: T, i: number) => V, initial?: V) {
        return this.data.reduceRight<V>(func, initial);
    }

    public reverse() {
        return this.data.reverse();
    }

    @sharesElements
    public slice(start = 0, end = this.length) {
        return this.data.slice(start, end);
    }

    public some(func: (v: T, i: number, array: T[]) => boolean) {
        return this.data.some(func);
    }

    public sort(callbackfn?: (value1: T, value2: T) => number): T[] {
        return this.data.sort(callbackfn);
    }

    @borrows("this")
    @sharesElements
    public [Symbol.iterator]() {
        return this.data.values();
    }

    @sharesElements
    public toReversed() {
        return this.data.toReversed();
    }

    @sharesElements
    public toSorted(callbackfn?: (value1: T, value2: T) => number): T[] {
        return this.data.toSorted(callbackfn);
    }

    @borrows("this")
    @sharesElements
    public values() {
        return this.data.values();
    }

    @sharesElements
    public with(index: int, value: T) {
        return this.data._with(index, value);
    }

    @sharesElements("V")
    public flatMap<V>(func: (v: T, i: number, array: T[]) => V[]): V[] {
        return this.data.flatMap<V>(func);
    }

    @sharesElements
    public toSpliced(start: int, deleteCount?: int, ...items: T[]): T[] {
        return __toSpliced(this.data, start, deleteCount === undefined ? this.data.length : deleteCount, items);
    }
}

static class Array {
    public of(...arg) {
        return arg;
    }

    public from(arrayLike) {
        return [...arrayLike];
    }
}

// what a typed array's elements add up to with no initial value: a number, as each is in JavaScript (the total of two u8
// was a u8, TypeScriptCompiler#1631), but a 64-bit element's own type, a bigint's
type TypedArrayTotal<T> = T extends s64 ? T : T extends u64 ? T : number;

// what a typed array's element is where it is read: a number for a Float32Array, as in JavaScript - the float is
// widened, so `v * v` of a callback is not rounded to single precision (TypeScriptCompiler#2553, #2560). What is
// stored back (map's result, fill) is a T.
type TypedArrayRead<T> = T extends f32 ? number : T;

// an element given to a typed array's `from`: a text is the number it says (its address was taken for one, #248)
function __elementNumber<U>(value: U): U extends string ? number : U {
    if (typeof value == "string") return Number(value);
    else return value;
}

// A window of `count` elements, from `first` on, of an array that other TypedArrays may share, as
// in JavaScript: subarray() gives a second window onto the same elements, so a write through one is
// seen through the other. The elements are held through a Shared handle, so under -mm=own each window
// holds a count of them and none owns them alone. The length is fixed, as in JavaScript: there is no
// push, pop, shift, unshift or splice. Not here: set(array, offset), which the indexer's set(index,
// value) takes the name of, as a class cannot overload a method. `from` takes an array, not any iterable.
class TypedArray<T> {
    private store: Shared<T[]>;
    private first: int;
    private count: int;
    // the buffer its elements are the bytes of, once it has one: given to the constructor, or asked for (`buffer`)
    private backing: ArrayBuffer | null = null;
    private overShared = false;

    constructor(data: T[] = []) {
        this.first = 0;
        this.count = data.length;
        this.store = new Shared<T[]>(data);
    }

    // `length` elements, each 0, as in JavaScript: new Uint8Array(4096) is a buffer for Stdio.read
    // (an array's new elements are 0 when its length is set: no second pass over them here, #202)
    constructor(length: int) {
        const data: T[] = [];
        data.length = length;

        this.first = 0;
        this.count = length;
        this.store = new Shared<T[]>(data);
    }

    // a copy of another's elements, as new Uint8Array(other) is: the two share nothing
    constructor(source: TypedArray<T>) {
        const data: T[] = [];
        const count = source.count;
        data.length = count;
        const first = source.first;
        for (let i = 0; i < count; i++) {
            __storeInside(data, i, __loadInside(source.store.value, first + i));
        }

        this.first = 0;
        this.count = count;
        this.store = new Shared<T[]>(data);
    }

    // A window onto a buffer's bytes, as in JavaScript: a write through either is seen through the other, and through a
    // DataView of it (TypeScriptCompiler#2171). The store is the buffer's own array, read as elements of T: `first` and
    // `count` are in elements, and nothing here asks that array for its length, which is in bytes
    constructor(buffer: ArrayBuffer | SharedArrayBuffer, byteOffset = 0, length?: int) {
        if (__MEMORY_MODEL__ == "own") {
            // (the buffer owns its bytes alone)
            throw new TypeError("a typed array over an ArrayBuffer is not supported under -mm=own; use a DataView");
        } else {
            const size = sizeof<T>();
            const start = <int>byteOffset;
            if (start < 0 || start % size != 0) {
                throw new RangeError("start offset of a typed array should be a multiple of its element's size");
            }

            const bytes = buffer.byteLength;
            let count: int = 0;
            if (length === undefined) {
                if (bytes % size != 0) {
                    throw new RangeError("byte length of a typed array should be a multiple of its element's size");
                }

                if (start > bytes) {
                    throw new RangeError("Start offset is outside the bounds of the buffer");
                }

                count = <int>((bytes - start) / size);
            } else {
                count = length;
                if (count < 0 || start + count * size > bytes) {
                    throw new RangeError("Invalid typed array length");
                }
            }

            this.first = <int>(start / size);
            this.count = count;
            let held = buffer.__bytes();
            this.store = new Shared<T[]>(LoadReference(<Reference<T[]>>ReferenceOf(held)));
            if (buffer instanceof ArrayBuffer) this.backing = buffer;
            else this.overShared = true;
        }
    }

    // Uint8Array.of(1, 2), Float64Array.from([1.5, 2.5], x => x * 2) (TypeScriptCompiler#1675)
    public static of(...values: T[]): TypedArray<T> {
        const result = new TypedArray<T>(values.length);
        for (let i = 0; i < values.length; i++) result.set(i, values[i]);
        return result;
    }

    public static from<U>(source: U[], map?: (value: U, index: int) => number): TypedArray<T> {
        const result = new TypedArray<T>(source.length);
        for (let i = 0; i < source.length; i++) {
            result.set(i, map ? <T>map(source[i], i) : <T>__elementNumber(source[i]));
        }

        return result;
    }

    public static get BYTES_PER_ELEMENT(): int {
        return sizeof<T>();
    }

    public [index: int]: T;

    // Outside the window a read gives 0 and a write does nothing. JavaScript reads undefined, which a
    // T cannot hold, and drops the write. Unchecked, a subarray would reach the elements around it.
    // Inside it the element is in the store, so it is read and written with no growth and no check
    // for an empty array (__loadInside / __storeInside): an array's write would check its length again.
    public get(index: int): T {
        if (index < 0 || index >= this.count) {
            return <T>0;
        }

        return __loadInside(this.store.value, this.first + index);
    }

    public set(index: int, value: T) {
        if (index < 0 || index >= this.count) {
            return;
        }

        __storeInside(this.store.value, this.first + index, value);
    }

    // `a.set(source, offset)`: the elements of an array or of another typed array, copied first, as the two may share
    // their store (a subarray, or the array this one was made of). The compiler calls it so: `set` is the indexer's
    // name here (TypeScriptCompiler#2172). Two that share nothing - nearly every call - need no copy: the elements go
    // straight into the window, which the check says they fit in, with no check for each. The copy, when there is
    // one, is made at its length, not grown by push (#202)
    public __setFrom<A>(source: A, offset: int = 0) {
        const count: int = source.length;
        if (offset < 0 || count + offset > this.length) {
            throw new RangeError("offset is out of bounds");
        }

        if (count == 0) {
            return;
        }

        const store = this.store.value;
        const first = this.first + offset;
        // a typed array of the same elements: its bytes, moved at once. memmove copies as if through a buffer, so two
        // windows of the same elements need no copy first, and it is the C library's copy: twice the speed of the
        // loop below for 32 KB (#217)
        if (__fits<string, __TypeMark<A, TypedArray<T>>>("")) {
            const other = <TypedArray<T>>source;
            memmove(<Opaque>Ref(store[first]), <Opaque>Ref(other.store.value[other.first]), <index>(count * sizeof<T>()));
            return;
        }

        // an array shares the store when it is the one this was made of, a typed array when it is a window of the same
        // elements, or of the same buffer: either way their elements start at the same place
        const elements = <index>Ref(store[0]);
        let shared = false;
        if (typeof source == "array") {
            shared = <index>Ref(source[0]) == elements;
        } else {
            shared = source.__storeAddress() == elements;
        }

        if (!shared) {
            for (let i = 0; i < count; i++) __storeInside(store, first + i, <T>source[i]);
            return;
        }

        const data: T[] = [];
        data.length = count;
        for (let i = 0; i < count; i++) __storeInside(data, i, <T>source[i]);
        for (let i = 0; i < count; i++) __storeInside(store, first + i, __loadInside(data, i));
    }

    // where the elements it shares with other windows start (a window of at least one element): see __setFrom
    public __storeAddress(): index {
        return <index>Ref(this.store.value[0]);
    }

    public get length() {
        return this.count;
    }

    public get BYTES_PER_ELEMENT(): int {
        return sizeof<T>();
    }

    public get byteLength(): int {
        return this.count * sizeof<T>();
    }

    // where the window starts in the elements it shares, in bytes: 0 unless it is a subarray
    public get byteOffset(): int {
        return this.first * sizeof<T>();
    }

    // The buffer the elements are in, the same one each time and for every subarray (TypeScriptCompiler#2289). An array made
    // of a length or of values keeps them as an array until it is asked for: they are put in a buffer then
    public get buffer(): ArrayBuffer {
        if (__MEMORY_MODEL__ == "own") {
            // (the buffer owns its bytes alone)
            throw new TypeError("the buffer of a typed array is not supported under -mm=own; use a DataView of an ArrayBuffer");
        } else {
            if (this.overShared) {
                throw new TypeError("the buffer of a typed array over a SharedArrayBuffer is not supported");
            }

            const backing = this.backing;
            if (backing != null) return backing;

            const made = new ArrayBuffer(this.count * sizeof<T>());
            const window = new TypedArray<T>(made);
            for (let i = 0; i < this.count; i++) window[i] = this[i];
            this.store = window.store;
            this.first = 0;
            this.backing = made;
            return made;
        }
    }

    // The element itself, for Atomics and for the reads and writes that hand the elements to C. Only
    // the reference is taken here, never an atomic operation: every method of a generic class is
    // built for each T it is used with, and Float32Array and Float64Array are TypedArrays too, which
    // LLVM's integer atomics do not take. The window's elements are one block, so a reference to the
    // first reaches them all.
    public __elementRef(index: int): Reference<T> {
        if (index < 0 || index >= this.count) {
            throw new RangeError();
        }

        return Ref(this.store.value[this.first + index]);
    }

    // a relative index, as JavaScript takes one: a negative one counts from the end, and the result
    // is in [0, length]
    private __clamp(index: int): int {
        if (index < 0) {
            index = index + this.count;
            return index < 0 ? 0 : index;
        }

        return index > this.count ? this.count : index;
    }

    // a new TypedArray of its own elements, a copy of those from `from` up to `to`
    private __copy(from: int, to: int): TypedArray<T> {
        const data: T[] = [];
        if (to > from) {
            data.length = to - from;
            for (let i = from; i < to; i++) {
                data[i - from] = this[i];
            }
        }

        return new TypedArray<T>(data);
    }

    public at(index: int): TypedArrayRead<T> | undefined {
        if (index < 0) {
            index = index + this.count;
        }

        if (index < 0 || index >= this.count) {
            return undefined;
        }

        return this[index];
    }

    // copyWithin, fill, reverse and sort return `this`: under -mm=own `@lends` tells their callers in another
    // module, which can't read these bodies, that the result borrows it
    @lends("this")
    public copyWithin(target: int, start = 0, end = this.length): TypedArray<T> {
        const to = this.__clamp(target);
        const from = this.__clamp(start);
        const until = this.__clamp(end);
        let count = until - from;
        if (count > this.count - to) {
            count = this.count - to;
        }

        // backwards when the ranges overlap that way, as memmove would
        if (to > from) {
            for (let i = count - 1; i >= 0; i--) this[to + i] = this[from + i];
        } else {
            for (let i = 0; i < count; i++) this[to + i] = this[from + i];
        }

        return this;
    }

    // the iterators read the window as it is when they get to each element: under -mm=own they may
    // not outlive it
    @borrows("this")
    public entries() {
        return this.__entries();
    }

    @borrows("this")
    public keys() {
        return this.__keys();
    }

    @borrows("this")
    public values() {
        return this.__values();
    }

    @borrows("this")
    public [Symbol.iterator]() {
        return this.__values();
    }

    // The elements are read through `this` at each step, not kept in the state: under -mm=own the
    // state borrows the array itself, as Map's does.
    @borrows("this")
    private *__entries() {
        for (let i = 0; i < this.count; i++) {
            const v = this.store.value[this.first + i];
            yield [i, v];
        }
    }

    @borrows("this")
    private *__keys() {
        for (let i = 0; i < this.count; i++) {
            yield i;
        }
    }

    @borrows("this")
    private *__values() {
        for (let i = 0; i < this.count; i++) {
            yield this.store.value[this.first + i];
        }
    }

    public every(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => boolean) {
        for (let i = 0; i < this.count; i++) if (!func(this[i], i, this)) return false;
        return true;
    }

    public some(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => boolean) {
        for (let i = 0; i < this.count; i++) if (func(this[i], i, this)) return true;
        return false;
    }

    @lends("this")
    public fill(value: T, start = 0, end = this.length): TypedArray<T> {
        // (both ends are in the window: no check for each element)
        const until = this.first + this.__clamp(end);
        const store = this.store.value;
        for (let i = this.first + this.__clamp(start); i < until; i++) __storeInside(store, i, value);
        return this;
    }

    public filter(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => boolean): TypedArray<T> {
        const data: T[] = [];
        for (let i = 0; i < this.count; i++) {
            const v = this[i];
            if (func(v, i, this)) data.push(v);
        }

        return new TypedArray<T>(data);
    }

    public find(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => boolean): TypedArrayRead<T> | undefined {
        for (let i = 0; i < this.count; i++) if (func(this[i], i, this)) return this[i];
        return undefined;
    }

    public findIndex(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => boolean) {
        for (let i = 0; i < this.count; i++) if (func(this[i], i, this)) return i;
        return -1;
    }

    public findLast(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => boolean): TypedArrayRead<T> | undefined {
        for (let i = this.count - 1; i >= 0; i--) if (func(this[i], i, this)) return this[i];
        return undefined;
    }

    public findLastIndex(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => boolean) {
        for (let i = this.count - 1; i >= 0; i--) if (func(this[i], i, this)) return i;
        return -1;
    }

    public forEach(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => void) {
        for (let i = 0; i < this.count; i++) func(this[i], i, this);
    }

    // SameValueZero, as in JavaScript: NaN is found, where indexOf does not find it
    public includes(searchElement: T, fromIndex = 0) {
        return this.__find(searchElement, this.__clamp(fromIndex), true) >= 0;
    }

    // The first element from `from` on that is the one looked for (`sameValueZero`: or both are NaN), -1 when there
    // is none. A search loop leaves at the first hit, which no compiler makes a vector loop of: 64 elements at a time
    // are only counted - a loop with one way out, compared 16 or 32 at once - and the block with a hit in it, and
    // what is left after the last whole block, is walked one by one (#217).
    private __find(searchElement: T, from: int, sameValueZero: boolean): int {
        const store = this.store.value;
        const first: int = this.first;
        const until: int = first + this.count;
        const nan = sameValueZero && searchElement != searchElement;
        let i: int = first + from;
        if (!nan) {
            const blocks: int = until - 63;
            while (i < blocks) {
                let hits: int = 0;
                for (let k = 0; k < 64; k++) hits += __loadInside(store, i + k) == searchElement ? 1 : 0;
                if (hits != 0) break;
                i += 64;
            }
        }

        for (; i < until; i++) {
            const v = __loadInside(store, i);
            if (v == searchElement || (nan && v != v)) return i - first;
        }

        return -1;
    }

    public indexOf(searchElement: T, fromIndex = 0) {
        return this.__find(searchElement, this.__clamp(fromIndex), false);
    }

    public lastIndexOf(searchElement: T, fromIndex = this.length - 1) {
        let i = fromIndex < 0 ? fromIndex + this.count : fromIndex;
        if (i >= this.count) {
            i = this.count - 1;
        }

        for (; i >= 0; i--) if (this[i] == searchElement) return i;
        return -1;
    }

    // (appended to one result, as an array's join: #206)
    public join(separator = ",") {
        let result = "";
        const count: int = this.count;
        for (let i = 0; i < count; i++) {
            if (i > 0) result += separator;
            result += this[i];
        }

        return result;
    }

    public toString() {
        return this.join();
    }

    // the locale and its options are taken but not applied, as for an array
    public toLocaleString(locales?: string | string[], options?: ToLocaleStringOptions) {
        return this.join();
    }

    // a TypedArray of the same kind, as in JavaScript: each result is stored as a T
    public map(func: (v: TypedArrayRead<T>, i: number, array: TypedArray<T>) => T): TypedArray<T> {
        const data: T[] = [];
        data.length = this.count;
        for (let i = 0; i < this.count; i++) data[i] = func(this[i], i, this);
        return new TypedArray<T>(data);
    }

    public reduce<V = TypedArrayTotal<T>>(func: (v: V, t: TypedArrayRead<T>, i: number) => V, initial?: V): V {
        if (initial == undefined) {
            if (this.count <= 0) {
                throw new TypeError("Reduce of empty array with no initial value");
            }

            const first = <TypedArrayTotal<T>>this[0];
            if (__is<V, TypedArrayTotal<T>>(first)) {
                let result = <V>this[0];
                for (let i = 1; i < this.count; i++) result = func(result, this[i], i);
                return result;
            }
            else if (__fits<string, __MayBeNumeric<V>>("")) {
                // (a number of another type, or that may be undefined: `reduce<number | undefined>(f)`)
                let result = <V><any>this[0];
                for (let i = 1; i < this.count; i++) result = func(result, this[i], i);
                return result;
            }

            // the elements are numbers, which such a result can't start from: nothing was returned (#241)
            throw new TypeError("Reduce to another type than the elements' needs an initial value");
        }
        else {
            let result = initial;
            for (let i = 0; i < this.count; i++) result = func(result, this[i], i);
            return result;
        }
    }

    public reduceRight<V = TypedArrayTotal<T>>(func: (v: V, t: TypedArrayRead<T>, i: number) => V, initial?: V): V {
        if (initial == undefined) {
            if (this.count <= 0) {
                throw new TypeError("Reduce of empty array with no initial value");
            }

            const first = <TypedArrayTotal<T>>this[0];
            if (__is<V, TypedArrayTotal<T>>(first)) {
                let result = <V>this[this.count - 1];
                for (let i = this.count - 2; i >= 0; i--) result = func(result, this[i], i);
                return result;
            }
            else if (__fits<string, __MayBeNumeric<V>>("")) {
                // (a number of another type, or that may be undefined: `reduce<number | undefined>(f)`)
                let result = <V><any>this[this.count - 1];
                for (let i = this.count - 2; i >= 0; i--) result = func(result, this[i], i);
                return result;
            }

            // the elements are numbers, which such a result can't start from: nothing was returned (#241)
            throw new TypeError("Reduce to another type than the elements' needs an initial value");
        }
        else {
            let result = initial;
            for (let i = this.count - 1; i >= 0; i--) result = func(result, this[i], i);
            return result;
        }
    }

    @lends("this")
    public reverse(): TypedArray<T> {
        for (let i = 0, j = this.count - 1; i < j; i++, j--) {
            const v = this[i];
            this[i] = this[j];
            this[j] = v;
        }

        return this;
    }

    public slice(start = 0, end = this.length): TypedArray<T> {
        return this.__copy(this.__clamp(start), this.__clamp(end));
    }

    // a window onto the same elements, from `begin` up to `end`: nothing is copied
    public subarray(begin = 0, end = this.length): TypedArray<T> {
        const from = this.__clamp(begin);
        const until = this.__clamp(end);
        const view = new TypedArray<T>(0);
        if (__MEMORY_MODEL__ != "own") {
            // (both have the one buffer: it is made before there are two)
            if (this.overShared) view.overShared = true;
            else view.backing = this.buffer;
        }

        view.store = this.store;
        view.first = this.first + from;
        view.count = until > from ? until - from : 0;
        return view;
    }

    // By value with no compare function, as in JavaScript (an Array sorts by text): NaN goes last.
    // Stable, as Array's sort is: the window's elements are sorted as an array and put back.
    @lends("this")
    public sort(callbackfn?: (value1: T, value2: T) => number): TypedArray<T> {
        const data: T[] = [];
        data.length = this.count;
        for (let i = 0; i < this.count; i++) data[i] = this[i];
        if (callbackfn) {
            data.sort(callbackfn);
        } else {
            data.sort((a: T, b: T) => {
                if (a < b) return -1;
                if (a > b) return 1;
                if (a == b) return 0;
                // one of them is NaN, which goes after every number
                if (a != a) return b != b ? 0 : 1;
                return -1;
            });
        }

        for (let i = 0; i < this.count; i++) this[i] = data[i];
        return this;
    }

    public toReversed(): TypedArray<T> {
        return this.slice().reverse();
    }

    public toSorted(callbackfn?: (value1: T, value2: T) => number): TypedArray<T> {
        return this.slice().sort(callbackfn);
    }

    public with(index: int, value: T): TypedArray<T> {
        if (index < 0) {
            index = index + this.count;
        }

        if (index < 0 || index >= this.count) {
            throw new RangeError();
        }

        const copy = this.slice();
        copy[index] = value;
        return copy;
    }
}

type Int8Array = TypedArray<s8>;

type Uint8Array = TypedArray<u8>;

type Int16Array = TypedArray<s16>;

type Uint16Array = TypedArray<u16>;

type Int32Array = TypedArray<s32>;

type Uint32Array = TypedArray<u32>;

type BigInt64Array = TypedArray<s64>;

type BigUint64Array = TypedArray<u64>;

type Float32Array = TypedArray<f32>;

type Float64Array = TypedArray<f64>;

// IEEE 754 binary16, the element of Float16Array and of DataView's getFloat16 and setFloat16, and
// what Math.f16round rounds to: an f16, kept as its bits. Generic only so that a program that never
// uses them does not get them (see sleep).
namespace __Float16 {
    // the nearest binary16, ties to even, as JavaScript rounds: too large is Infinity, too small 0
    function encode<X = int>(x: number): u16 {
        let half: f16 = <f16>x;
        let bits: u16 = 0;
        memcpy(<Opaque>Ref(bits), <Opaque>Ref(half), 2);
        return bits;
    }

    function decode<X = int>(bits: u16): number {
        let given: u16 = bits;
        let half: f16 = <f16>0;
        memcpy(<Opaque>Ref(half), <Opaque>Ref(given), 2);
        return <number>half;
    }
}

// The two typed arrays whose element is not a C type: Uint8ClampedArray keeps a byte, and a number
// written to it is clamped into 0..255 and rounded half to even, where Uint8Array wraps it;
// Float16Array keeps the bits of a binary16 (see __Float16). Each element is a `number` to the
// program, as in JavaScript, and is converted on the way in and out. S, the kept element, tells the
// two apart: u8 is Uint8ClampedArray, u16 is Float16Array. Otherwise as TypedArray: a window that
// subarray() shares, a fixed length, and the same methods.
class ConvertingTypedArray<S> {
    private elements: TypedArray<S>;

    // an element on the way in and out: E, the kept element, says which kind it is (see above)
    private static encode<E>(value: number): E {
        if (sizeof<E>() == 1) {
            // JavaScript's ToUint8Clamp
            if (!(value > 0)) return <E>0;
            if (value >= 255) return <E>255;
            const floor = Math.floor(value);
            const half = floor + 0.5;
            if (value > half) return <E>(floor + 1);
            if (value < half) return <E>floor;
            return <E>(floor % 2 == 0 ? floor : floor + 1);
        }

        return <E>__Float16.encode(value);
    }

    private static decode<E>(element: E): number {
        if (sizeof<E>() == 1) {
            return element;
        }

        return __Float16.decode(<u16>element);
    }

    constructor(data: number[] = []) {
        this.elements = new TypedArray<S>(data.length);
        for (let i = 0; i < data.length; i++) {
            this.elements[i] = ConvertingTypedArray.encode<S>(data[i]);
        }
    }

    // `length` elements, each 0
    constructor(length: int) {
        this.elements = new TypedArray<S>(length);
    }

    // a copy of another's elements: the two share nothing
    constructor(source: ConvertingTypedArray<S>) {
        this.elements = new TypedArray<S>(source.elements);
    }

    public static of(...values: number[]): ConvertingTypedArray<S> {
        return new ConvertingTypedArray<S>(values);
    }

    public static from<U>(source: U[], map?: (value: U, index: int) => number): ConvertingTypedArray<S> {
        const result = new ConvertingTypedArray<S>(source.length);
        for (let i = 0; i < source.length; i++) {
            result.set(i, map ? map(source[i], i) : <number>__elementNumber(source[i]));
        }

        return result;
    }

    public [index: int]: number;

    // outside the window a read gives 0 and a write does nothing, as TypedArray's
    public get(index: int): number {
        return ConvertingTypedArray.decode<S>(this.elements[index]);
    }

    public set(index: int, value: number) {
        this.elements[index] = ConvertingTypedArray.encode<S>(value);
    }

    // `a.set(source, offset)`: the elements of an array or of another typed array, copied first, as the two may share
    // their store. The compiler calls it so: `set` is the indexer's name here (TypeScriptCompiler#2172)
    public __setFrom<A>(source: A, offset: int = 0) {
        const count = source.length;
        if (offset < 0 || count + offset > this.length) {
            throw new RangeError("offset is out of bounds");
        }

        if (count == 0) {
            return;
        }

        // as TypedArray's: a copy only of what shares its elements with this one
        const elements = this.elements.__storeAddress();
        let shared = false;
        if (typeof source == "array") {
            shared = <index>Ref(source[0]) == elements;
        } else {
            shared = source.__storeAddress() == elements;
        }

        if (!shared) {
            for (let i = 0; i < count; i++) this[i + offset] = <number>source[i];
            return;
        }

        // (the copy at its length, not grown by push)
        const data: number[] = [];
        data.length = count;
        for (let i = 0; i < count; i++) __storeInside(data, i, <number>source[i]);
        for (let i = 0; i < count; i++) this[i + offset] = __loadInside(data, i);
    }

    public __storeAddress(): index {
        return this.elements.__storeAddress();
    }

    public get length() {
        return this.elements.length;
    }

    public get BYTES_PER_ELEMENT(): int {
        return sizeof<S>();
    }

    public get byteLength(): int {
        return this.elements.byteLength;
    }

    public get byteOffset(): int {
        return this.elements.byteOffset;
    }

    public get buffer(): ArrayBuffer {
        return this.elements.buffer;
    }

    // one of the same kind around `elements`
    private __around(elements: TypedArray<S>): ConvertingTypedArray<S> {
        const result = new ConvertingTypedArray<S>(0);
        result.elements = elements;
        return result;
    }

    private __clamp(index: int): int {
        const count = this.elements.length;
        if (index < 0) {
            index = index + count;
            return index < 0 ? 0 : index;
        }

        return index > count ? count : index;
    }

    public at(index: int): number | undefined {
        if (index < 0) {
            index = index + this.length;
        }

        if (index < 0 || index >= this.length) {
            return undefined;
        }

        return this[index];
    }

    @lends("this")
    public copyWithin(target: int, start = 0, end = this.length): ConvertingTypedArray<S> {
        this.elements.copyWithin(target, start, end);
        return this;
    }

    @borrows("this")
    public entries() {
        return this.__entries();
    }

    @borrows("this")
    public keys() {
        return this.elements.keys();
    }

    @borrows("this")
    public values() {
        return this.__values();
    }

    @borrows("this")
    public [Symbol.iterator]() {
        return this.__values();
    }

    @borrows("this")
    private *__entries() {
        for (let i = 0; i < this.length; i++) {
            const v = this[i];
            yield [i, v];
        }
    }

    @borrows("this")
    private *__values() {
        for (let i = 0; i < this.length; i++) {
            yield this[i];
        }
    }

    public every(func: (v: number, i: number, array: ConvertingTypedArray<S>) => boolean) {
        for (let i = 0; i < this.length; i++) if (!func(this[i], i, this)) return false;
        return true;
    }

    public some(func: (v: number, i: number, array: ConvertingTypedArray<S>) => boolean) {
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) return true;
        return false;
    }

    // the value is converted once, as JavaScript does
    @lends("this")
    public fill(value: number, start = 0, end = this.length): ConvertingTypedArray<S> {
        this.elements.fill(ConvertingTypedArray.encode<S>(value), start, end);
        return this;
    }

    public filter(func: (v: number, i: number, array: ConvertingTypedArray<S>) => boolean): ConvertingTypedArray<S> {
        const data: number[] = [];
        for (let i = 0; i < this.length; i++) {
            const v = this[i];
            if (func(v, i, this)) data.push(v);
        }

        return new ConvertingTypedArray<S>(data);
    }

    public find(func: (v: number, i: number, array: ConvertingTypedArray<S>) => boolean): number | undefined {
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) return this[i];
        return undefined;
    }

    public findIndex(func: (v: number, i: number, array: ConvertingTypedArray<S>) => boolean) {
        for (let i = 0; i < this.length; i++) if (func(this[i], i, this)) return i;
        return -1;
    }

    public findLast(func: (v: number, i: number, array: ConvertingTypedArray<S>) => boolean): number | undefined {
        for (let i = this.length - 1; i >= 0; i--) if (func(this[i], i, this)) return this[i];
        return undefined;
    }

    public findLastIndex(func: (v: number, i: number, array: ConvertingTypedArray<S>) => boolean) {
        for (let i = this.length - 1; i >= 0; i--) if (func(this[i], i, this)) return i;
        return -1;
    }

    public forEach(func: (v: number, i: number, array: ConvertingTypedArray<S>) => void) {
        for (let i = 0; i < this.length; i++) func(this[i], i, this);
    }

    // SameValueZero: NaN is found, where indexOf does not find it
    public includes(searchElement: number, fromIndex = 0) {
        for (let i = this.__clamp(fromIndex); i < this.length; i++) {
            const v = this[i];
            if (v == searchElement || (v != v && searchElement != searchElement)) return true;
        }

        return false;
    }

    public indexOf(searchElement: number, fromIndex = 0) {
        for (let i = this.__clamp(fromIndex); i < this.length; i++) if (this[i] == searchElement) return i;
        return -1;
    }

    public lastIndexOf(searchElement: number, fromIndex = this.length - 1) {
        let i = fromIndex < 0 ? fromIndex + this.length : fromIndex;
        if (i >= this.length) {
            i = this.length - 1;
        }

        for (; i >= 0; i--) if (this[i] == searchElement) return i;
        return -1;
    }

    // (appended to one result, as an array's join: #206)
    public join(separator = ",") {
        let result = "";
        const count: int = this.length;
        for (let i = 0; i < count; i++) {
            if (i > 0) result += separator;
            result += this[i];
        }

        return result;
    }

    public toString() {
        return this.join();
    }

    // the locale and its options are taken but not applied, as for an array
    public toLocaleString(locales?: string | string[], options?: ToLocaleStringOptions) {
        return this.join();
    }

    // each result is converted as a write is: a Uint8ClampedArray's map clamps
    public map(func: (v: number, i: number, array: ConvertingTypedArray<S>) => number): ConvertingTypedArray<S> {
        const result = new ConvertingTypedArray<S>(this.length);
        for (let i = 0; i < this.length; i++) result[i] = func(this[i], i, this);
        return result;
    }

    public reduce<V = number>(func: (v: V, t: number, i: number) => V, initial?: V): V {
        if (initial == undefined) {
            if (this.length <= 0) {
                throw new TypeError("Reduce of empty array with no initial value");
            }

            if (__is<V, number>(this[0])) {
                let result = <V>this[0];
                for (let i = 1; i < this.length; i++) result = func(result, this[i], i);
                return result;
            }
            else if (__fits<string, __MayBeNumeric<V>>("")) {
                // (a number of another type, or that may be undefined: `reduce<number | undefined>(f)`)
                let result = <V><any>this[0];
                for (let i = 1; i < this.length; i++) result = func(result, this[i], i);
                return result;
            }

            // the elements are numbers, which such a result can't start from: nothing was returned (#241)
            throw new TypeError("Reduce to another type than the elements' needs an initial value");
        }
        else {
            let result = initial;
            for (let i = 0; i < this.length; i++) result = func(result, this[i], i);
            return result;
        }
    }

    public reduceRight<V = number>(func: (v: V, t: number, i: number) => V, initial?: V): V {
        if (initial == undefined) {
            if (this.length <= 0) {
                throw new TypeError("Reduce of empty array with no initial value");
            }

            if (__is<V, number>(this[0])) {
                let result = <V>this[this.length - 1];
                for (let i = this.length - 2; i >= 0; i--) result = func(result, this[i], i);
                return result;
            }
            else if (__fits<string, __MayBeNumeric<V>>("")) {
                // (a number of another type, or that may be undefined: `reduce<number | undefined>(f)`)
                let result = <V><any>this[this.length - 1];
                for (let i = this.length - 2; i >= 0; i--) result = func(result, this[i], i);
                return result;
            }

            // the elements are numbers, which such a result can't start from: nothing was returned (#241)
            throw new TypeError("Reduce to another type than the elements' needs an initial value");
        }
        else {
            let result = initial;
            for (let i = this.length - 1; i >= 0; i--) result = func(result, this[i], i);
            return result;
        }
    }

    @lends("this")
    public reverse(): ConvertingTypedArray<S> {
        this.elements.reverse();
        return this;
    }

    public slice(start = 0, end = this.length): ConvertingTypedArray<S> {
        return this.__around(this.elements.slice(start, end));
    }

    // a window onto the same elements: nothing is copied
    public subarray(begin = 0, end = this.length): ConvertingTypedArray<S> {
        return this.__around(this.elements.subarray(begin, end));
    }

    // By value with no compare function, NaN last; stable. The values are sorted, not the kept
    // elements: a binary16's bits do not sort as its value does.
    @lends("this")
    public sort(callbackfn?: (value1: number, value2: number) => number): ConvertingTypedArray<S> {
        const data: number[] = [];
        data.length = this.length;
        for (let i = 0; i < this.length; i++) data[i] = this[i];
        if (callbackfn) {
            data.sort(callbackfn);
        } else {
            data.sort((a: number, b: number) => {
                if (a < b) return -1;
                if (a > b) return 1;
                if (a == b) return 0;
                if (a != a) return b != b ? 0 : 1;
                return -1;
            });
        }

        for (let i = 0; i < this.length; i++) this[i] = data[i];
        return this;
    }

    public toReversed(): ConvertingTypedArray<S> {
        return this.slice().reverse();
    }

    public toSorted(callbackfn?: (value1: number, value2: number) => number): ConvertingTypedArray<S> {
        return this.slice().sort(callbackfn);
    }

    public with(index: int, value: number): ConvertingTypedArray<S> {
        if (index < 0) {
            index = index + this.length;
        }

        if (index < 0 || index >= this.length) {
            throw new RangeError();
        }

        const copy = this.slice();
        copy[index] = value;
        return copy;
    }
}

type Uint8ClampedArray = ConvertingTypedArray<u8>;

type Float16Array = ConvertingTypedArray<u16>;

// Atomic operations on an integer TypedArray's elements, each sequentially consistent, as in
// JavaScript. Each is one LLVM atomic `load`, `store`, `atomicrmw` or `cmpxchg` on the element. The
// operation codes are written out, not passed in: the builtins take them only as constants. The
// value is a `number`, as in JavaScript, and wraps to the element's width (300 added to a Uint8Array
// element adds 44). A TypedArray cannot view a SharedArrayBuffer, so an operation acts on the elements
// the array shares with its subarrays: threads share the array itself (see Thread.spawn).
// `waitAsync` is not here: there is no event loop to resolve its promise.
namespace Atomics {
    // atomicrmw operations: 0 xchg, 1 add, 2 sub, 3 and, 5 or, 6 xor; ordering 7: seq_cst

    function add<T>(typedArray: TypedArray<T>, index: int, value: number): T {
        return atomicrmw(1, typedArray.__elementRef(index), <T>value, 7);
    }

    function sub<T>(typedArray: TypedArray<T>, index: int, value: number): T {
        return atomicrmw(2, typedArray.__elementRef(index), <T>value, 7);
    }

    function and<T>(typedArray: TypedArray<T>, index: int, value: number): T {
        return atomicrmw(3, typedArray.__elementRef(index), <T>value, 7);
    }

    function or<T>(typedArray: TypedArray<T>, index: int, value: number): T {
        return atomicrmw(5, typedArray.__elementRef(index), <T>value, 7);
    }

    function xor<T>(typedArray: TypedArray<T>, index: int, value: number): T {
        return atomicrmw(6, typedArray.__elementRef(index), <T>value, 7);
    }

    function exchange<T>(typedArray: TypedArray<T>, index: int, value: number): T {
        return atomicrmw(0, typedArray.__elementRef(index), <T>value, 7);
    }

    // the value that was there; the replacement is written only when that was `expectedValue`
    function compareExchange<T>(typedArray: TypedArray<T>, index: int, expectedValue: number, replacementValue: number): T {
        return cmpxchg(typedArray.__elementRef(index), <T>expectedValue, <T>replacementValue, 7, 7)[0];
    }

    function load<T>(typedArray: TypedArray<T>, index: int): T {
        return atomicload(typedArray.__elementRef(index), 7);
    }

    // returns the value stored, as JavaScript does, not the one it replaced
    function store<T>(typedArray: TypedArray<T>, index: int, value: number): T {
        const stored = <T>value;
        atomicstore(typedArray.__elementRef(index), stored, 7);
        return stored;
    }

    // generic, like `sleep`: a plain function here is built into the library and into every
    // program too, and a debug link then finds it defined twice
    function isLockFree<T = int>(size: T): boolean {
        return size == 1 || size == 2 || size == 4 || size == 8;
    }

    // Sleeps until notify wakes it, while the element is `value`: "not-equal" at once when it is
    // not, "timed-out" after `timeout` milliseconds (none: forever). Int32Array and BigInt64Array
    // only, as in JavaScript - any other 4- or 8-byte array is compared as the integer it holds.
    function wait<T>(typedArray: TypedArray<T>, index: int, value: number, timeout?: number): string {
        const element = typedArray.__elementRef(index);
        const timeoutMs = timeout == undefined ? Infinity : timeout;
        let result = 0;
        switch (sizeof<T>()) {
            case 4:
                result = tslang_atomics_wait32(<Reference<s32>>element, <s32>value, timeoutMs);
                break;
            case 8:
                result = tslang_atomics_wait64(<Reference<s64>>element, <s64>value, timeoutMs);
                break;
            default:
                throw new TypeError("Atomics.wait takes an Int32Array or a BigInt64Array");
        }

        return result == 0 ? "ok" : result == 1 ? "not-equal" : "timed-out";
    }

    // wakes the first `count` threads waiting on the element (none given: all of them), in the
    // order they began to wait, and says how many it woke
    function notify<T>(typedArray: TypedArray<T>, index: int, count?: number): int {
        const element = typedArray.__elementRef(index);
        return tslang_atomics_notify(<Opaque>element, count == undefined ? -1 : <int>count);
    }
}

// The object operations of JavaScript's Reflect. A target is read through `any`: its keys are looked up
// at run time by the type it had when it was boxed, as `x[k]`, `k in x` and `Object.keys(x)` of `any`
// look them up - a class's public fields and accessors (its actual class's, a base's too) and its
// methods, an object literal's or a tuple's fields, an array's or a string's indices. A key is a string
// or a number; there are no symbol keys. Under -mm=own, where `any` has no keys, get, set, has, ownKeys
// and deleteProperty are compile errors.
// A dictionary (`{ [key: string]: T }`, ObjectDictionary) gains and loses keys: set adds one, deleteProperty
// removes one, and it is extensible until preventExtensions (or Object.seal, Object.freeze) closes it. Any
// other object's keys are fixed when it is made, as a sealed object's are: isExtensible is false, set of a
// key it does not have is false, and so is deleteProperty of a key it has. An array is extensible (it grows
// by one past its end) but can't be closed: preventExtensions of one is false. What can't be done throws a
// TypeError saying the method is not available: as there are no prototypes or property descriptors,
// getPrototypeOf, setPrototypeOf, defineProperty and getOwnPropertyDescriptor.
namespace Reflect {
    // null and undefined are not objects, a TypeError as in JavaScript. The target is not boxed: under
    // -mm=own it stays the caller's.
    function __checkObject<T>(target: T, method: string): void {
        if (target == null) {
            throw new TypeError("Reflect." + method + " called on non-object");
        }
    }

    // the target as `any`, its keys then looked up at run time
    function __object<T>(target: T, method: string): any {
        __checkObject(target, method);
        const value: any = target;
        return value;
    }

    // the value of the key, undefined when the target has no such key; a method reads bound to its object
    function get<T, K>(target: T, propertyKey: K): any {
        return __object(target, "get")[propertyKey];
    }

    // false when the value can't be written: the target has no such key, the key's type does not take
    // the value, or the target is held by value (an object literal or a tuple boxed as `any` is a copy)
    function set<T, K, V>(target: T, propertyKey: K, value: V): boolean {
        const object = __object(target, "set");
        try {
            object[propertyKey] = value;
            return true;
        } catch (e) {
            return false;
        }
    }

    function has<T, K>(target: T, propertyKey: K): boolean {
        return propertyKey in __object(target, "has");
    }

    // the keys Object.keys gives: a class's public fields, base class first, not its accessors or
    // methods (an optional field only once it is set); an array's indices, without JavaScript's
    // "length", which is not enumerable
    function ownKeys<T>(target: T): string[] {
        return Object.keys(__object(target, "ownKeys"));
    }

    // what has no counterpart here: a TypeError, so a program does not go on with a made-up answer
    function __notAvailable<T = int>(method: string, reason: string): T {
        throw new TypeError("Reflect." + method + " is not available: " + reason);
    }

    // true when the target no longer has the key: a dictionary's entry is deleted, unless it is sealed or
    // frozen (false); any other object is sealed, false for a key it has
    function deleteProperty<T, K>(target: T, propertyKey: K): boolean {
        const object = __object(target, "deleteProperty");
        if (!(propertyKey in object)) {
            return true;
        }

        if (Object.isSealed(object)) {
            return false;
        }

        delete object[propertyKey];
        return true;
    }

    function defineProperty<T, K, A>(target: T, propertyKey: K, attributes: A): boolean {
        return __notAvailable<boolean>("defineProperty", "there are no property descriptors");
    }

    function getOwnPropertyDescriptor<T, K>(target: T, propertyKey: K): any {
        return __notAvailable<any>("getOwnPropertyDescriptor", "there are no property descriptors");
    }

    function getPrototypeOf<T>(target: T): any {
        return __notAvailable<any>("getPrototypeOf", "there are no prototypes");
    }

    function setPrototypeOf<T, P>(target: T, proto: P): boolean {
        return __notAvailable<boolean>("setPrototypeOf", "there are no prototypes");
    }

    // by the target's own type, not through `any`: a dictionary that is not closed, or an array
    function isExtensible<T>(target: T): boolean {
        __checkObject(target, "isExtensible");
        return Object.isExtensible(target);
    }

    // true when the target can't gain a key now: a dictionary is closed, an object with fixed keys already
    // is; an array can't be (false)
    function preventExtensions<T>(target: T): boolean {
        __checkObject(target, "preventExtensions");
        Object.preventExtensions(target);
        return !Object.isExtensible(target);
    }

    // `target(...argumentsList)`. A function is not called with a `this` of the caller's choosing:
    // thisArgument is not used, and a function that declares a `this` parameter is a compile error.
    function apply<F, A, This>(target: F, thisArgument: This, argumentsList: A) {
        return target(...argumentsList);
    }

    // `new target(...argumentsList)`. Under -mm=own the array is only lent, so a constructor can't keep
    // a string or an object from it.
    function construct<C, A>(target: C, argumentsList: A) {
        return new target(...argumentsList);
    }
}

// What a thread runs: the function, then its result or what it threw. The thread reaches it only
// through the Opaque handed to the native side, so the ThreadHandle keeps it until join.
class ThreadStart<R> {
    result: R;
    failed = false;
    message: string = "";

    constructor(public fn: () => R) {}

    run() {
        try {
            const result = this.fn();
            this.result = result;
        } catch (e) {
            this.failed = true;
            this.message = e instanceof Error ? (<Error>e).message : `${e}`;
        }
    }
}

// the native thread's entry point: generic, as `sleep` is, so it is built into the program that
// spawns and not twice into a debug link
function __thread_entry<R>(arg: Opaque): u32 {
    const start = <ThreadStart<R>>arg;
    start.run();
    return 0;
}

// A running thread. join() waits for it to end and gives back what its function returned, or
// throws an Error with the message of what the function threw. Join every thread: the function and
// what it captured live until then.
class ThreadHandle<R> {
    private handle: Opaque;
    private joined = false;

    constructor(private start: ThreadStart<R>) {
        // -mm=rc: the thread takes and drops references to what the function captured while this
        // thread does too, so their counts change atomically from here on (erased under the
        // other models)
        Shared.share(this.start);
        this.handle = tslang_thread_spawn(__thread_entry<R>, <Opaque>this.start);
    }

    join(): R {
        if (!this.joined) {
            tslang_thread_join(this.handle);
            this.joined = true;
        }

        // a new Error, not the one thrown: under -mm=own what the thread threw belongs to its
        // ThreadStart and can't be thrown again from here
        if (this.start.failed) {
            throw new Error(this.start.message);
        }

        return this.start.result;
    }
}

namespace Thread {
    // runs `fn` on a new thread. Shared memory is what both threads reach: an Int32Array the
    // function captured, say, used through Atomics.
    function spawn<R>(fn: () => R): ThreadHandle<R> {
        return new ThreadHandle<R>(new ThreadStart<R>(fn));
    }

    // how many threads the machine runs at once (0 when it can't tell)
    function hardwareConcurrency<T = int>(): u32 {
        return tslang_thread_hardware_concurrency();
    }
}

// A one-way queue between threads: one side pushes, the other takes, in the order pushed. Both
// threads reach it through a Shared each function captures (see Thread.spawn). What is pushed is
// handed over, not copied: under -mm=own it moves in and out; elsewhere the pusher should leave it
// alone. The items stay in a TypeScript array, so the collector sees them under -mm=gc and they keep
// their counts under -mm=rc. Worker is built on it (docs/worker-design.md).
class MessageQueue<T> {
    private items: T[] = [];
    // What take hands out, the oldest last: filled from `items` when it runs empty, so each item
    // is moved once. Shifting them off `items` moved every item left down for each one taken.
    private outbox: T[] = [];
    // [0] the lock (1 taken); [1] bumped on each push and on close, which a taker waits on;
    // [2] closed (1)
    private sync = new Int32Array(3);

    // queues the item and wakes a taker; false, and the item is dropped, once the queue is closed
    push(item: T): boolean {
        // -mm=rc: the taker drops what the pusher made, so its count changes atomically from here
        // (erased under the other models)
        Shared.share(item);

        this.lock();
        if (this.sync[2] != 0) {
            this.unlock();
            return false;
        }

        this.items.push(item);
        Atomics.add(this.sync, 1, 1);
        this.unlock();
        Atomics.notify(this.sync, 1);
        return true;
    }

    // The next item. Waits for one up to `timeout` milliseconds (none: as long as it takes); undefined
    // when the time is up, or once the queue is closed and nothing is left in it. With `stops` it is one of the waits that
    // process.untilStopped ends.
    take(timeout?: number, stops = false): T | undefined {
        const forever = timeout == undefined;
        const deadline = forever ? 0 : Date.now() + timeout;
        while (true) {
            this.lock();
            if (this.outbox.length == 0) {
                while (this.items.length > 0) this.outbox.push(this.items.pop());
            }

            if (this.outbox.length > 0) {
                const item = this.outbox.pop();
                this.unlock();
                return item;
            }

            const closed = this.sync[2] != 0;
            const seen = Atomics.load(this.sync, 1);
            this.unlock();
            if (closed) {
                return undefined;
            }

            let left = forever ? 0 : deadline - Date.now();
            if (!forever && left <= 0) {
                return undefined;
            }

            const looks = stops && tslang_stop_watched() != 0;
            if (looks) {
                tslang_stop_end_wait();
                if (forever || left > 50) {
                    left = 50;
                }
            }

            if (forever && !looks) {
                Atomics.wait(this.sync, 1, seen);
            } else {
                Atomics.wait(this.sync, 1, seen, left);
            }
        }
    }

    // no more pushes; a taker gets what is left, then undefined
    close() {
        this.lock();
        this.sync[2] = 1;
        Atomics.add(this.sync, 1, 1);
        this.unlock();
        Atomics.notify(this.sync, 1);
    }

    // drops every item still queued
    clear() {
        this.lock();
        this.items.length = 0;
        this.outbox.length = 0;
        this.unlock();
    }

    // close() and clear() at once: a taker gets nothing more, not even what was queued before
    discard() {
        this.lock();
        this.sync[2] = 1;
        this.items.length = 0;
        this.outbox.length = 0;
        Atomics.add(this.sync, 1, 1);
        this.unlock();
        Atomics.notify(this.sync, 1);
    }

    get closed() {
        return Atomics.load(this.sync, 2) != 0;
    }

    get length() {
        this.lock();
        const length = this.items.length + this.outbox.length;
        this.unlock();
        return length;
    }

    private lock() {
        while (Atomics.compareExchange(this.sync, 0, 0, 1) != 0) {
            Atomics.wait(this.sync, 0, 1);
        }
    }

    private unlock() {
        Atomics.store(this.sync, 0, 0);
        Atomics.notify(this.sync, 0, 1);
    }
}

// A message as a handler gets it (MDN's MessageEvent; `origin`, `ports` and `source` are not here)
class MessageEvent<T> {
    constructor(public data: T) {}
}

// What a worker posts toward the thread that made it: a message, or an error for something it threw.
// One queue carries both, as the events themselves, so errors arrive in order with the messages and
// each is taken out whole (under -mm=own nothing has to move out of a field).
type WorkerPost<Out> = MessageEvent<Out> | ErrorEvent;

// The worker's side of a Worker (MDN's DedicatedWorkerGlobalScope). The worker's function gets it as
// its parameter, `self` by convention, since a program has one global scope here; a handler that
// captures `self` posts and closes through it, as worker code in a browser does.
class WorkerScope<In, Out> {
    // none set: a message is dropped. Always a function, so a message is handed to it on every path,
    // which -mm=own needs to know where the message goes.
    onmessage: (e: MessageEvent<In>) => void;
    private closing: boolean;

    constructor(private toCreator: Shared<MessageQueue<WorkerPost<Out>>>, public name: string) {
        this.onmessage = (e: MessageEvent<In>) => {};
        this.closing = false;
    }

    // queues the message for the thread that made the worker
    postMessage(message: Out) {
        this.toCreator.value.push(new MessageEvent<Out>(message));
    }

    // ends the worker once the handler running now returns; messages still queued for it are dropped
    close() {
        this.closing = true;
    }

    get closed() {
        return this.closing;
    }

    // queues an error event for the thread that made the worker. A copy of the text: under -mm=own the
    // caller's text is borrowed from what was thrown.
    postError(text: string) {
        this.toCreator.value.push(new ErrorEvent(text + ""));
    }
}

// What a worker's thread runs: the function, then each message to onmessage until the worker closes.
// The thread reaches it only through the Opaque handed to the native side, so the Worker keeps it
// until join, as ThreadHandle keeps its ThreadStart. (A closure given to Thread.spawn can't do this
// under -mm=own: it can't take `body`, a parameter of the Worker's constructor, with it.)
//
// What the worker throws becomes an error event, as in a browser: a throw from a handler, and the
// worker goes on to the next message; a throw from `body`, and the worker ends. The event carries
// the text alone: under -mm=own the thrown object is the worker's.
class WorkerStart<In, Out> {
    constructor(public body: (self: WorkerScope<In, Out>) => void, public toWorker: Shared<MessageQueue<In>>,
                public toCreator: Shared<MessageQueue<WorkerPost<Out>>>, public name: string) {}

    run() {
        // the scope keeps a second handle to the queue, and a string of its own: under -mm=own a
        // string kept by a callee is copied by hand (this object keeps its `name` until join)
        const scope = new WorkerScope<In, Out>(this.toCreator, this.name + "");
        try {
            let started = true;
            try {
                this.body(scope);
            } catch (e) {
                scope.postError(e instanceof Error ? `${(<Error>e).message}` : `${e}`);
                started = false;
            }

            while (started && !scope.closed) {
                const message = this.toWorker.value.take();
                if (message == undefined) {
                    break;
                }

                try {
                    scope.onmessage(new MessageEvent<In>(message));
                } catch (e) {
                    scope.postError(e instanceof Error ? `${(<Error>e).message}` : `${e}`);
                }
            }
        } finally {
            // nothing more reaches the worker, and the creator sees it end
            this.toWorker.value.close();
            this.toWorker.value.clear();
            this.toCreator.value.close();
        }
    }
}

// the native thread's entry point for a worker: generic, as `sleep` is: see there
function __worker_entry<In, Out>(arg: Opaque): u32 {
    const start = <WorkerStart<In, Out>>arg;
    start.run();
    return 0;
}

// A worker (MDN's Worker): `body` runs on a new thread with the worker's scope, sets its onmessage,
// and returns; the worker then handles each message posted to it until it calls close(). There is no
// event loop to deliver what the worker posts back, so the creating thread asks: receive() takes the
// next message, dispatch() hands what has arrived to onmessage, join() does so until the worker has
// closed and then ends its thread. What the worker throws goes to onerror. A worker that never
// closes, as most browser workers, is ended with terminate(). Join or terminate every worker. A
// message is handed over, not copied: under -mm=own it moves; elsewhere the sender should leave it
// alone. See docs/worker-design.md.
class Worker<In, Out> {
    // none set: join() drops what the worker posts. Always a function: see WorkerScope.onmessage.
    onmessage: (e: MessageEvent<Out>) => void;
    // none set: the error is printed to stderr, as a browser logs it to the console
    onerror: (e: ErrorEvent) => void;
    private toWorker: Shared<MessageQueue<In>>;
    private toCreator: Shared<MessageQueue<WorkerPost<Out>>>;
    private start: WorkerStart<In, Out>;
    private handle: Opaque;
    private joined: boolean;

    // -mm=own: the worker keeps `body` and `name` until join, so the caller gives them up
    @keeps("body", "name")
    constructor(body: (self: WorkerScope<In, Out>) => void, name: string = "") {
        // each side holds its own handle to both queues: the fields keep one pair, the WorkerStart
        // the other
        const toWorker = new Shared(new MessageQueue<In>());
        const toCreator = new Shared(new MessageQueue<WorkerPost<Out>>());
        this.toWorker = toWorker;
        this.toCreator = toCreator;
        this.start = new WorkerStart<In, Out>(body, toWorker, toCreator, name);
        this.onmessage = (e: MessageEvent<Out>) => {};
        this.onerror = (e: ErrorEvent) => {
            console.error(`Worker error: ${e.message}`);
        };
        this.joined = false;
        // -mm=rc: both threads take and drop references to what the worker reaches, so their counts
        // change atomically from here on (erased under the other models)
        Shared.share(this.start);
        this.handle = tslang_thread_spawn(__worker_entry<In, Out>, <Opaque>this.start);
    }

    // queues the message for the worker; dropped once the worker has closed
    postMessage(message: In) {
        this.toWorker.value.push(message);
    }

    // The next message from the worker, without calling onmessage; an error the worker reported on
    // the way is handed to onerror. Waits up to `timeout` milliseconds for each (none: as long as it
    // takes); undefined when the time is up, or once the worker has ended and everything it posted has
    // been taken.
    receive(timeout?: number): MessageEvent<Out> | undefined {
        while (true) {
            // also when there is always a message
            tslang_stop_end_wait();
            const post = this.toCreator.value.take(timeout, true);
            if (post == undefined) {
                return undefined;
            }

            if (post instanceof ErrorEvent) {
                this.onerror(<ErrorEvent>post);
                continue;
            }

            return <MessageEvent<Out>>post;
        }
    }

    // hands each message from the worker to onmessage, and each error to onerror, until the worker has
    // closed; then ends its thread
    join() {
        while (true) {
            const post = this.toCreator.value.take();
            if (post == undefined) {
                break;
            }

            if (post instanceof ErrorEvent) {
                this.onerror(<ErrorEvent>post);
            } else {
                this.onmessage(<MessageEvent<Out>>post);
            }
        }

        this.endThread();
    }

    // Hands each message and error that has arrived from the worker to onmessage / onerror, and says
    // how many. With nothing arrived yet, waits up to `timeout` milliseconds for the first (none: does
    // not wait). This is the creating thread's event loop, called from its own loop.
    dispatch(timeout?: number): int {
        let count = 0;
        let wait = timeout == undefined ? 0 : timeout;
        if (wait > 0) {
            tslang_stop_end_wait();
        }

        while (true) {
            const post = this.toCreator.value.take(wait, true);
            if (post == undefined) {
                return count;
            }

            if (post instanceof ErrorEvent) {
                this.onerror(<ErrorEvent>post);
            } else {
                this.onmessage(<MessageEvent<Out>>post);
            }

            count++;
            wait = 0;
        }
    }

    // Ends the worker: what was queued for it is dropped, it stops once the handler running now
    // returns (it is not interrupted: a handler that never returns makes this wait for good), its
    // thread ends, and what it posted that was not yet delivered is dropped. After this, onmessage and
    // onerror are not called again for this worker and postMessage is ignored. Again: does nothing.
    terminate() {
        this.toWorker.value.discard();
        this.endThread();
        this.toCreator.value.discard();
    }

    // true once the worker has ended and everything it posted has been taken
    get closed() {
        return this.toCreator.value.closed && this.toCreator.value.length == 0;
    }

    private endThread() {
        if (!this.joined) {
            this.joined = true;
            tslang_thread_join(this.handle);
        }
    }
}

// Bytes to and from the standard streams, as they are: on Windows each call puts its stream in
// binary mode and back, so a "\n" stays one byte and a 0x1A does not end the input (console.log
// and console.readLine keep text mode). There is no ArrayBuffer under a Uint8Array, so `read` fills
// its elements, which a subarray of it shares. Each is generic, as `sleep` is: see there. See src/wrappers/io.cpp.
namespace Stdio {
    // Reads stdin into `buffer` and says how many bytes it read: it fills the buffer unless the
    // input ends first, so fewer than buffer.length means the input has ended, and 0 that nothing
    // was left.
    function read<T = u8>(buffer: Uint8Array): int {
        if (buffer.length == 0) {
            return 0;
        }

        return stdio_read(<Opaque>buffer.__elementRef(0), buffer.length);
    }

    // the rest of stdin, to its end
    function readAll<T = u8>(): Uint8Array {
        const bytes: u8[] = [];
        const chunk: u8[] = [];
        chunk.length = 4096;
        let count = 0;
        while ((count = stdio_read(<Opaque>Ref(chunk[0]), chunk.length)) > 0) {
            for (let i = 0; i < count; i++) {
                bytes.push(chunk[i]);
            }
        }

        return new Uint8Array(bytes);
    }

    // writes the bytes to stdout and flushes them; says how many it wrote
    function write<T = u8>(bytes: Uint8Array): int {
        if (bytes.length == 0) {
            return 0;
        }

        return stdio_write_bytes(1, <Opaque>bytes.__elementRef(0), bytes.length);
    }

    // the same, to stderr
    function writeError<T = u8>(bytes: Uint8Array): int {
        if (bytes.length == 0) {
            return 0;
        }

        return stdio_write_bytes(2, <Opaque>bytes.__elementRef(0), bytes.length);
    }
}

// The text an os call left (wrappers/os.cpp), `length` bytes of it, as a string of its own.
// T is the length's type, taken from the argument: a type parameter nothing names can't be
// worked out where one generic function calls another.
function __os_text<T = int>(length: T): string {
    const buffer: u8[] = [];
    buffer.length = length + 1;
    buffer[length] = 0;
    if (length > 0) {
        tslang_os_result_copy_to(<Opaque>Ref(buffer[0]), length);
    }

    // a copy: buffer goes with this function
    return <string><Opaque>Ref(buffer[0]) + "";
}

// The same, as bytes.
function __os_bytes<T = int>(length: T): Uint8Array {
    const bytes: u8[] = [];
    bytes.length = length;
    if (length > 0) {
        tslang_os_result_copy_to(<Opaque>Ref(bytes[0]), length);
    }

    return new Uint8Array(bytes);
}

// The error an os call ran into, in Node's words: "ENOENT: no such file or directory, open 'a.txt'".
// `length` is tslang_os_result_length()
function __os_error<T = int>(length: T): Error {
    return new Error(__os_text(length));
}

// the text of a tslang_file_* handle, as a string of its own
function __file_text<T = int>(file: Opaque, length: T): string {
    const buffer: u8[] = [];
    buffer.length = length + 1;
    buffer[length] = 0;
    if (length > 0) {
        tslang_file_text_copy_to(file, <Opaque>Ref(buffer[0]), length);
    }

    return <string><Opaque>Ref(buffer[0]) + "";
}

// process.parseArgs. Every program that calls it has all of this in it, so it is kept small: what does not depend on the
// options is outside of parseArgs, which is compiled for each set of them, and nothing goes through an `any`.

// Whether `name` is how the field is written as an option: "out-dir" for `outDir`, "use-http-proxy" for `useHTTPProxy`.
// Compared letter by letter, without a string for it.
function __option_is<T = int>(field: string, name: string) {
    let at = 0;
    let before = 45;
    for (let i = 0; i < field.length; i++) {
        let c = field.charCodeAt(i);
        const own = c;
        if (c >= 65 && c <= 90) {
            // the first of a word: after a small letter, or before one; not after "-" or "_"
            const after = i + 1 < field.length ? field.charCodeAt(i + 1) : 0;
            if (before != 45 && before != 95 && (before < 65 || before > 90 || (after >= 97 && after <= 122))) {
                if (at >= name.length || name.charCodeAt(at) != 45) {
                    return false;
                }

                at++;
            }

            c += 32;
        }

        if (at >= name.length || name.charCodeAt(at) != c) {
            return false;
        }

        at++;
        before = own;
    }

    return at == name.length;
}

// The field's name as an option, as __option_is takes it. Only for process.optionsHelp.
function __option_name<T = int>(field: string) {
    let name = "";
    let before = 45;
    for (let i = 0; i < field.length; i++) {
        const c = field.charCodeAt(i);
        const after = i + 1 < field.length ? field.charCodeAt(i + 1) : 0;
        if (c >= 65 && c <= 90 && before != 45 && before != 95
            && (before < 65 || before > 90 || (after >= 97 && after <= 122))) {
            name += "-";
        }

        name += field.substring(i, i + 1).toLowerCase();
        before = c;
    }

    return name;
}

// the field that `name` is the option of, or ""
function __option_field<T>(values: T, name: string) {
    for (const k in values) {
        if (__option_is(k, name)) {
            return k + "";
        }
    }

    return "";
}

// the type of the field's default, or "" when there is no such field
function __option_type<T>(values: T, field: string) {
    for (const k in values) {
        if (k == field) {
            return "" + typeof values[k];
        }
    }

    return "";
}

function __option_has_fraction<T = int>(type: string) {
    return type == "number" || type == "f64" || type == "f32" || type == "f16";
}

function __option_is_number<T = int>(text: string) {
    // Number() takes white space around it, and no text at all for 0
    return text.length > 0 && text.charCodeAt(0) > 32 && text.charCodeAt(text.length - 1) > 32 && isFinite(Number(text));
}

// a function, so that a list of anything but strings is an error when the program is compiled
function __option_add<T = int>(list: string[], text: string) {
    list.push(text + "");
}

// Goes through the arguments, an option at a time.
class __OptionReader<T = int> {
    // the option as it was given, for a message: "--port" or "-p"
    given = "";
    // "port", or "" for a letter, which is then in `letter`
    name = "";
    letter = "";
    text = "";
    private hasText = false;
    private all: string[] = [];
    private next = 0;
    private ended = false;
    // what is left of -abc
    private letters = "";

    constructor(args?: string[]) {
        if (args == undefined) {
            const own = process.argv();
            for (let i = 1; i < own.length; i++) {
                this.all.push(own[i] + "");
            }
        } else {
            for (let i = 0; i < args.length; i++) {
                this.all.push(args[i] + "");
            }
        }
    }

    fail(what: string) {
        throw new Error("Option '" + this.given + "' " + what);
    }

    // To the next option; false when there is none. What is no option goes to `positionals`.
    read(positionals: string[]) {
        this.hasText = false;
        while (this.letters.length == 0) {
            if (this.next >= this.all.length) {
                return false;
            }

            const arg = this.all[this.next] + "";
            this.next++;
            if (this.ended || arg == "-" || !arg.startsWith("-")) {
                positionals.push(arg + "");
            } else if (arg == "--") {
                this.ended = true;
            } else if (arg.startsWith("--")) {
                const equals = arg.indexOf("=");
                const end = equals < 0 ? arg.length : equals;
                this.given = arg.substring(0, end);
                this.name = arg.substring(2, end);
                this.letter = "";
                if (equals >= 0) {
                    this.text = arg.substring(equals + 1);
                    this.hasText = true;
                }

                return true;
            } else {
                this.letters = arg.substring(1);
            }
        }

        this.name = "";
        this.letter = this.letters.substring(0, 1);
        this.given = "-" + this.letter;
        this.letters = this.letters.substring(1);
        if (this.letters.startsWith("=")) {
            this.text = this.letters.substring(1);
            this.hasText = true;
            this.letters = "";
        }

        return true;
    }

    // Takes the value of an option of this type into `text`, and gives it as a number when it is to be one.
    take(type: string) {
        if (type == "boolean") {
            if (this.hasText) {
                this.fail("takes no value");
            }

            return 0;
        }

        const isText = type == "string" || type == "array";
        if (type == "object" || type == "null" || type == "function" || type == "undefined") {
            this.fail("has a default of a type no text can be made: " + type);
        }

        if (!this.hasText) {
            if (this.letters.length > 0) {
                this.text = this.letters + "";
                this.letters = "";
            } else {
                if (this.next >= this.all.length) {
                    this.fail("needs a value");
                }

                this.text = this.all[this.next] + "";
                this.next++;
                // likely the next option, and the value was forgotten
                if (this.text.startsWith("-") && this.text != "-" && (isText || !__option_is_number(this.text))) {
                    this.fail("needs a value; if '" + this.text + "' is it, write " + this.given + "=" + this.text);
                }
            }
        }

        if (isText) {
            return 0;
        }

        if (!__option_is_number(this.text)) {
            this.fail("needs a number, not '" + this.text + "'");
        }

        const value = Number(this.text);
        if (!__option_has_fraction(type)) {
            if (value != Math.floor(value)) {
                this.fail("needs a whole number, not '" + this.text + "'");
            }

            this.inRange(value >= -9007199254740991 && value <= 9007199254740991);
        }

        return value;
    }

    inRange(is: boolean) {
        if (!is) {
            this.fail("is out of range: '" + this.text + "'");
        }
    }
}

// a time as Node writes it: 12.345ms, 1.143s, 1:02.345 (m:ss.mmm), 1:00:02.345 (h:mm:ss.mmm)
function __console_time_text<T = int>(milliseconds: number) {
    if (milliseconds < 1000) {
        return `${Number(milliseconds.toFixed(3))}ms`;
    }

    if (milliseconds < 60000) {
        return `${(milliseconds / 1000).toFixed(3)}s`;
    }

    // (whole milliseconds: 119999.9 is 2:00.000, not 1:60.000)
    const whole = Math.round(milliseconds);
    const hours = Math.floor(whole / 3600000);
    const minutes = `${Math.floor(whole / 60000) % 60}`;
    const seconds = ((whole % 60000) / 1000).toFixed(3).padStart(6, "0");
    return hours > 0
        ? `${hours}:${minutes.padStart(2, "0")}:${seconds} (h:mm:ss.mmm)`
        : `${minutes}:${seconds} (m:ss.mmm)`;
}

type ConsoleStyle = "bold" | "dim" | "italic" | "underline" | "inverse" | "red" | "green" | "yellow" | "blue" | "magenta" | "cyan"
    | "white" | "gray";

// The rest of console is in lib.ts, and console.table and console.dir are the compiler's. These are generic to be only in the
// programs that use them. A wrong label is told as Node does, and changes nothing.
namespace console {
    function time<T = int>(label = "default") {
        if (tslang_console_timer_start(label, performance.now()) == 0) {
            console.warn(`Warning: Label '${label}' already exists for console.time()`);
        }
    }

    function timeLog<T = int>(label = "default", ...data: string[]) {
        const now = performance.now();
        const start = tslang_console_timer(label, 0);
        if (start < 0) {
            console.warn(`Warning: No such label '${label}' for console.timeLog()`);
            return;
        }

        let text = `${label}: ${__console_time_text(now - start)}`;
        for (let i = 0; i < data.length; i++) {
            text += " " + data[i];
        }

        console.log(text);
    }

    function timeEnd<T = int>(label = "default") {
        const now = performance.now();
        const start = tslang_console_timer(label, 1);
        if (start < 0) {
            console.warn(`Warning: No such label '${label}' for console.timeEnd()`);
            return;
        }

        console.log(`${label}: ${__console_time_text(now - start)}`);
    }

    function count<T = int>(label = "default") {
        console.log(`${label}: ${tslang_console_count(label)}`);
    }

    function countReset<T = int>(label = "default") {
        if (tslang_console_count_reset(label) == 0) {
            console.warn(`Warning: Count for '${label}' does not exist`);
        }
    }

    // whether the user sees or types it: no pipe and no file
    function isTerminal<T = int>(stream: "stdin" | "stdout" | "stderr" = "stdout") {
        return tslang_console_is_terminal(stream == "stdin" ? 0 : stream == "stdout" ? 1 : 2) != 0;
    }

    // how many characters a line of the terminal has, or `otherwise` when stdout is none
    function columns<T = int>(otherwise = 80) {
        const count = tslang_console_columns();
        return count > 0 ? count : otherwise;
    }

    // The text in a style, for a terminal; as it is for a pipe or a file. NO_COLOR turns styles off, FORCE_COLOR on.
    function styleText<T = int>(style: ConsoleStyle, text: string, stream: "stdout" | "stderr" = "stdout") {
        const numbers = tslang_console_style(style, stream == "stdout" ? 1 : 2);
        if (numbers == 0) {
            return text + "";
        }

        const start = `\x1b[${Math.floor(numbers / 100)}m`;
        const end = `\x1b[${numbers % 100}m`;
        // A style within it that ends the same way: this one goes on after it. (Not by replaceAll, which brings the regular
        // expressions with it: the program was 260 KB larger.)
        let styled = start + "";
        let from = 0;
        let at = 0;
        while ((at = text.indexOf(end, from)) >= 0) {
            at += end.length;
            styled += text.substring(from, at) + start;
            from = at;
        }

        return styled + text.substring(from) + end;
    }

    // empties the terminal; a pipe or a file gets nothing
    function clear<T = int>() {
        tslang_console_clear();
    }

    // readLine for a password: nothing of it is shown. The prompt goes to stderr.
    function readHidden<T = int>(prompt = ""): string | null {
        stdio_write(2, prompt, prompt.length);
        const length = tslang_console_read_hidden();
        if (length < 0) {
            return null;
        }

        const buffer: u8[] = [];
        buffer.length = length + 1;
        buffer[length] = 0;
        if (length > 0) {
            stdio_line_copy_to(<string><Opaque>Ref(buffer[0]), length);
        }

        // a copy: buffer goes with this function
        return <string><Opaque>Ref(buffer[0]) + "";
    }
}

// The process, as Node's `process` has it, with functions where Node has properties: process.argv()
// rather than process.argv. See docs/process-fs.md.
namespace process {
    // The command line: argv()[0] is the program - under the JIT the script, as tslang was given it -
    // and the program's arguments follow. tslang's own options are not in it.
    function argv<T = int>(): string[] {
        const args: string[] = [];
        const count = tslang_process_argc();
        for (let i = 0; i < count; i++) {
            args.push(__os_text(tslang_process_argv(i)));
        }

        return args;
    }

    // Runs the function, and gives whether the program was stopped meanwhile: by Ctrl+C, or by the system. What this thread
    // waits for then throws a StopError, which ends the function; the program goes on after untilStopped, and can clean up.
    // A second stop ends it at once. See docs/process-fs.md.
    function untilStopped<T = int>(run: () => void) {
        const begun = tslang_stop_begin(__throw_stop_error<int>);
        if (begun < 0) {
            throw new Error("process.untilStopped runs on another thread");
        }

        let stopped = false;
        try {
            run();
        } catch (e: StopError) {
            // within another one the stop is that one's
            if (begun == 0) {
                throw e;
            }
        } finally {
            stopped = tslang_stop_end() != 0;
        }

        return stopped;
    }

    // whether untilStopped was stopped, for a long calculation, which waits for nothing; on any thread
    function stopping<T = int>() {
        return tslang_stop_requested() != 0;
    }

    // What parseArgs gives: the options, and what is none
    class ParsedArgs<T> {
        values: T;
        positionals: string[];

        constructor(values: T, positionals: string[]) {
            this.values = values;
            this.positionals = positionals;
        }
    }

    // The command line's options. `defaults` has one field for each, `outDir` for --out-dir, and its value says what the
    // option takes: a whole number, a number, a string, `false` or `true` for a switch, a string[] for one that may be
    // given several times. It is filled in and given back as `values`. `short` has the letters, { o: "outDir" } for -o.
    // `args` is the program's own arguments when it is not given. A mistake in them is an Error to show the user.
    // See docs/process-fs.md.
    function parseArgs<T, S = {}>(defaults: T, short: S = <S>{}, args?: string[]) {
        const values = defaults;
        const positionals: string[] = [];
        const reader = new __OptionReader(args);
        while (reader.read(positionals)) {
            let field = "";
            let on = true;
            if (reader.letter.length > 0) {
                for (const s in short) {
                    if (s == reader.letter) {
                        field = short[s] + "";
                    }
                }
            } else {
                field = __option_field(values, reader.name);
                if (field.length == 0 && reader.name.startsWith("no-")) {
                    field = __option_field(values, reader.name.substring(3));
                    on = false;
                }
            }

            const type = __option_type(values, field);
            if (type.length == 0 || (!on && type != "boolean")) {
                throw new Error("Unknown option '" + reader.given + "'");
            }

            const value = reader.take(type);
            for (const k in values) {
                if (k != field) {
                    continue;
                }

                // each test written out: a const for the type crashes the compiler (TypeScriptCompiler#2887)
                const list = values[k];
                if (typeof values[k] == "boolean") {
                    values[k] = on;
                } else if (Array.isArray(list)) {
                    __option_add(list, reader.text);
                } else if (typeof values[k] == "string") {
                    values[k] = reader.text + "";
                } else {
                    values[k] = value;
                    // the type of a whole number may be too small for it
                    reader.inRange(__option_has_fraction(type) || Number(values[k]) == value);
                }
            }
        }

        return new ParsedArgs<T>(values, positionals);
    }

    // The options as a text for --help, a line for each. `defaults` and `short` are those of parseArgs, and `about` says what
    // an option is for, by its field. A field there is not is an Error.
    function optionsHelp<T, D, S = {}>(defaults: T, about: D, short: S = <S>{}) {
        for (const a in about) {
            if (__option_type(defaults, a).length == 0) {
                throw new Error("optionsHelp: there is no option '" + a + "'");
            }
        }

        const names: string[] = [];
        const texts: string[] = [];
        let width = 0;
        for (const k in defaults) {
            let name = "    ";
            for (const s in short) {
                if (short[s] + "" == k) {
                    name = "-" + s + ", ";
                }
            }

            name += "--" + __option_name(k);
            let text = "";
            for (const a in about) {
                if (a == k) {
                    text = about[a] + "";
                }
            }

            let note = "";
            const value = defaults[k];
            if (typeof defaults[k] == "boolean") {
                // a switch that is on is turned off
                note = `${value}` == "true" ? "(default: on)" : "";
            } else if (Array.isArray(value)) {
                name += " <text>";
                note = "(may be repeated)";
            } else if (typeof defaults[k] == "string") {
                name += " <text>";
                note = `${value}`.length > 0 ? `(default: ${value})` : "";
            } else {
                name += " <number>";
                note = `(default: ${value})`;
            }

            width = Math.max(width, name.length);
            names.push(name);
            texts.push(text.length > 0 && note.length > 0 ? text + " " + note : text + note);
        }

        let help = "";
        for (let i = 0; i < names.length; i++) {
            help += (i > 0 ? "\n" : "") + ("  " + names[i].padEnd(width + 2) + texts[i]).trimEnd();
        }

        return help;
    }

    // the variable's value, or undefined when it is not set
    function getEnv<T = int>(name: string): string | undefined {
        const length = tslang_process_getenv(name);
        if (length < 0) {
            return undefined;
        }

        return __os_text(length);
    }

    // sets the variable for this process and the processes it starts; an empty name, or one with
    // an "=", is an Error
    function setEnv<T = int>(name: string, value: string): void {
        if (tslang_process_setenv(name, value) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // a variable that is not set is not an error
    function unsetEnv<T = int>(name: string): void {
        if (tslang_process_unsetenv(name) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // Every variable, [name, value]. Not a Map: this is above the Map class, and naming
    // Map<string, string> here made that type before Map was declared - the program's own
    // Map<string, string> then had no members.
    function env<T = int>(): [string, string][] {
        const vars: [string, string][] = [];
        const count = tslang_process_env_count();
        for (let i = 0; i < count; i++) {
            const entry = __os_text(tslang_os_entry(i));
            const equals = entry.indexOf("=");
            if (equals > 0) {
                // typed: a bare literal is a string[], not a pair
                const pair: [string, string] = [entry.substring(0, equals), entry.substring(equals + 1)];
                vars.push(pair);
            }
        }

        return vars;
    }

    // the working directory
    function cwd<T = int>(): string {
        const length = tslang_process_cwd();
        if (length < 0) {
            throw __os_error(tslang_os_result_length());
        }

        return __os_text(length);
    }

    function chdir<T = int>(directory: string): void {
        if (tslang_process_chdir(directory) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    function pid<T = int>(): int {
        return tslang_process_pid();
    }

    // "win32", "linux", "android" or "darwin", as Node's process.platform
    function platform<T = int>(): string {
        return __os_text(tslang_process_platform());
    }

    // Ends the process with `code`, once every stream is flushed. Nothing after it runs: no
    // finally block, no destructor.
    function exit<T = int>(code = 0): void {
        tslang_process_exit(code);
    }
}

// What fs.statSync tells of a path; symbolic links are followed.
interface FileStats {
    isFile: boolean;
    isDirectory: boolean;
    // in bytes
    size: number;
    // the last modification, in milliseconds since 1970 as Date takes them
    mtimeMs: number;
}

// the first of these variables that is set and not empty, or ""
function __os_first_of<T = int>(names: string[]) {
    for (const name of names) {
        const value = process.getEnv(name);
        if (value != undefined && value.length > 0) {
            return value + "";
        }
    }

    return "";
}

// The computer and its user, by Node's names. See docs/process-fs.md.
namespace os {
    // the user's own directory
    function homedir<T = int>() {
        const home = __os_first_of([process.platform() == "win32" ? "USERPROFILE" : "HOME"]);
        if (home.length > 0) {
            return home;
        }

        const length = tslang_os_homedir();
        if (length < 0) {
            throw __os_error(tslang_os_result_length());
        }

        return __os_text(length);
    }

    // where temporary files go, without a separator at its end
    function tmpdir<T = int>() {
        const platform = process.platform();
        if (platform == "win32") {
            let found = __os_first_of(["TEMP", "TMP"]);
            if (found.length == 0) {
                found = __os_first_of(["SystemRoot", "windir"]) + "\\temp";
            }

            return found.length > 1 && found.endsWith("\\") && !found.endsWith(":\\") ? found.substring(0, found.length - 1) : found;
        }

        const found = __os_first_of(["TMPDIR", "TMP", "TEMP"]);
        if (found.length == 0) {
            return platform == "android" ? "/data/local/tmp" : "/tmp";
        }

        return found.length > 1 && found.endsWith("/") ? found.substring(0, found.length - 1) : found;
    }

    function hostname<T = int>() {
        const length = tslang_os_hostname();
        if (length < 0) {
            throw __os_error(tslang_os_result_length());
        }

        return __os_text(length);
    }

    // how many threads are worth starting, at least 1
    function availableParallelism<T = int>() {
        const count = <int>Thread.hardwareConcurrency();
        return count > 0 ? count : 1;
    }

    // what ends a line in a text file of this system
    function EOL<T = int>() {
        return process.platform() == "win32" ? "\r\n" : "\n";
    }
}

interface MkdirOptions {
    // every missing parent too, and a directory already there is no error
    recursive?: boolean;
}

interface RmOptions {
    // a directory, and all it holds
    recursive?: boolean;
    // nothing there is no error
    force?: boolean;
}

interface WatchOptions {
    // what is below its directories too
    recursive?: boolean;
    // names of files and directories that are left out wherever they are, with what they hold: "node_modules"
    ignore?: string[];
}

// one of the texts of a tslang_watch_* handle, as a string of its own
function __watch_text<T = int>(watcher: Opaque, entry: T) {
    const length = tslang_watch_text(watcher, entry);
    const buffer: u8[] = [];
    buffer.length = length + 1;
    buffer[length] = 0;
    tslang_watch_copy_to(watcher, <Opaque>Ref(buffer[0]), length);
    return <string><Opaque>Ref(buffer[0]) + "";
}

// The file system, synchronously, by Node's names: readFileSync gives bytes, readTextFileSync (as
// Deno names it) a string. An error is an Error with Node's message. Paths are UTF-8.
// See docs/process-fs.md.
namespace fs {
    function existsSync<T = int>(path: string): boolean {
        let size: number = 0;
        let mtimeMs: number = 0;
        return tslang_fs_stat(path, Ref(size), Ref(mtimeMs)) > 0;
    }

    function statSync<T = int>(path: string): FileStats {
        let size: number = 0;
        let mtimeMs: number = 0;
        const kind = tslang_fs_stat(path, Ref(size), Ref(mtimeMs));
        if (kind < 0) {
            throw __os_error(tslang_os_result_length());
        }

        return { isFile: kind == 1, isDirectory: kind == 2, size: size, mtimeMs: mtimeMs };
    }

    // the file's bytes
    function readFileSync<T = u8>(path: string): Uint8Array {
        const length = tslang_fs_read_file(path);
        if (length < 0) {
            throw __os_error(tslang_os_result_length());
        }

        return __os_bytes(length);
    }

    // The file as text, UTF-8. A string ends at its first 0, so a 0 byte ends the text there:
    // readFileSync for a file that is not text.
    function readTextFileSync<T = int>(path: string): string {
        const length = tslang_fs_read_file(path);
        if (length < 0) {
            throw __os_error(tslang_os_result_length());
        }

        return __os_text(length);
    }

    // Writes the bytes to the file, which it creates or else empties first.
    function writeFileSync<T = u8>(path: string, data: Uint8Array): void {
        const empty = "";
        const status = data.length > 0
            ? tslang_fs_write_file(path, <Opaque>data.__elementRef(0), data.length, 0)
            : tslang_fs_write_file(path, <Opaque>empty, 0, 0);
        if (status != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    function writeTextFileSync<T = int>(path: string, text: string): void {
        if (tslang_fs_write_file(path, <Opaque>text, text.length, 0) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // Adds the bytes at the file's end; a file that is not there is created.
    function appendFileSync<T = u8>(path: string, data: Uint8Array): void {
        if (data.length == 0) {
            const empty = "";
            if (tslang_fs_write_file(path, <Opaque>empty, 0, 1) != 0) {
                throw __os_error(tslang_os_result_length());
            }

            return;
        }

        if (tslang_fs_write_file(path, <Opaque>data.__elementRef(0), data.length, 1) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    function appendTextFileSync<T = int>(path: string, text: string): void {
        if (tslang_fs_write_file(path, <Opaque>text, text.length, 1) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // the names in the directory, sorted; not "." or ".."
    function readdirSync<T = int>(path: string): string[] {
        const count = tslang_fs_read_dir(path);
        if (count < 0) {
            throw __os_error(tslang_os_result_length());
        }

        const names: string[] = [];
        for (let i = 0; i < count; i++) {
            names.push(__os_text(tslang_os_entry(i)));
        }

        return names;
    }

    function mkdirSync<T = int>(path: string, options?: MkdirOptions): void {
        let recursive = false;
        if (options != undefined) {
            if (options.recursive != undefined) {
                recursive = options.recursive;
            }
        }

        if (tslang_fs_mkdir(path, recursive ? 1 : 0) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // Makes a directory of a name that no other has, `prefix` and six random letters, and gives its path.
    function mkdtempSync<T = int>(prefix: string) {
        const length = tslang_fs_mkdtemp(prefix);
        if (length < 0) {
            throw __os_error(tslang_os_result_length());
        }

        return __os_text(length);
    }

    // a directory that `using` or remove() removes, with all it holds
    class TemporaryDirectory<T = int> {
        path: string;
        // where it is, whatever the working directory is by then; "" once it is removed
        private full = "";

        constructor(prefix: string) {
            const made = mkdtempSync(prefix);
            this.full = path.resolve(made);
            this.path = made;
        }

        // a second time it does nothing, and neither does it for one that is gone
        remove() {
            if (this.full.length > 0) {
                // not rmSync: with its options here, a program that gives it the same ones does not compile
                if (tslang_fs_remove(this.full, 1, 1) != 0) {
                    throw __os_error(tslang_os_result_length());
                }

                this.full = "";
            }
        }

        [Symbol.dispose]() {
            this.remove();
        }
    }

    function mkdtempDisposableSync<T = int>(prefix: string) {
        return new TemporaryDirectory(prefix);
    }

    // A file, or with `recursive` a directory and all it holds. With `force` a path that is not
    // there is no error.
    function rmSync<T = int>(path: string, options?: RmOptions): void {
        let recursive = false;
        let force = false;
        if (options != undefined) {
            if (options.recursive != undefined) {
                recursive = options.recursive;
            }

            if (options.force != undefined) {
                force = options.force;
            }
        }

        if (tslang_fs_remove(path, recursive ? 1 : 0, force ? 1 : 0) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // an empty directory
    function rmdirSync<T = int>(path: string): void {
        if (tslang_fs_rmdir(path) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // a file already at `newPath` is replaced
    function renameSync<T = int>(oldPath: string, newPath: string): void {
        if (tslang_fs_rename(oldPath, newPath) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // a file already at `dest` is replaced
    function copyFileSync<T = int>(src: string, dest: string): void {
        if (tslang_fs_copy_file(src, dest) != 0) {
            throw __os_error(tslang_os_result_length());
        }
    }

    // A file that is open: fs.openSync gives one, and `using` or close() closes it. For one thread.
    class File<T = u8> {
        path: string;
        private handle: Opaque | null = null;

        constructor(path: string, flags: string) {
            this.path = path + "";
            const handle = tslang_file_open(path, flags);
            if (tslang_file_is_open(handle) == 0) {
                const message = __file_text(handle, tslang_file_text_length(handle));
                tslang_file_free(handle);
                throw new Error(message);
            }

            this.handle = handle;
        }

        // Fills the buffer unless the file ends first, and says how many bytes it read: 0 at the end. From `position`
        // on when it is given, and the file's own does not move then.
        read(buffer: Uint8Array, position?: number): int {
            const handle = this.opened("read");
            if (buffer.length == 0) {
                return 0;
            }

            const bytes = <Opaque>buffer.__elementRef(0);
            const count = position == undefined
                ? tslang_file_read(handle, bytes, buffer.length, 0, 0)
                : tslang_file_read(handle, bytes, buffer.length, 1, position);
            this.check(handle, count);
            return count;
        }

        // The next line, without its "\n" or "\r\n"; undefined at the end. A line ends at its first 0, as a string does.
        readLine(): string | undefined {
            const handle = this.opened("read");
            const length = tslang_file_read_line(handle);
            this.check(handle, length);
            if (length < 0) {
                return undefined;
            }

            return __file_text(handle, length);
        }

        // Writes all of it; with "a" at the file's end. At `position` when it is given, and the file's own does not move.
        write(bytes: Uint8Array, position?: number): void {
            const handle = this.opened("write");
            if (bytes.length == 0) {
                return;
            }

            const first = <Opaque>bytes.__elementRef(0);
            this.check(handle, position == undefined
                ? tslang_file_write(handle, first, bytes.length, 0, 0)
                : tslang_file_write(handle, first, bytes.length, 1, position));
        }

        writeText(text: string): void {
            const handle = this.opened("write");
            this.check(handle, tslang_file_write(handle, <Opaque>text, text.length, 0, 0));
        }

        // where the next read or write starts
        get position(): number {
            return tslang_file_position(this.opened("seek"));
        }

        set position(value: number) {
            const handle = this.opened("seek");
            this.check(handle, tslang_file_set_position(handle, value));
        }

        // in bytes, now
        size(): number {
            const handle = this.opened("fstat");
            const size = tslang_file_size(handle);
            this.check(handle, size < 0 ? -2 : 0);

            return size;
        }

        // cuts the file there, or makes it longer with zeros; the position stays
        truncate(length: number = 0): void {
            const handle = this.opened("ftruncate");
            this.check(handle, tslang_file_truncate(handle, length));
        }

        // waits until what was written is on the disk
        sync(): void {
            const handle = this.opened("fsync");
            this.check(handle, tslang_file_sync(handle));
        }

        // a second time it does nothing
        close(): void {
            const handle = this.handle;
            if (handle == null) {
                return;
            }

            this.handle = null;
            if (tslang_file_close(handle) == 0) {
                tslang_file_free(handle);
                return;
            }

            const message = __file_text(handle, tslang_file_text_length(handle));
            tslang_file_free(handle);
            throw new Error(message);
        }

        [Symbol.dispose]() {
            this.close();
        }

        private opened(op: string): Opaque {
            const handle = this.handle;
            if (handle == null) {
                throw new Error(`EBADF: bad file descriptor, ${op} '${this.path}'`);
            }

            return handle;
        }

        private check(handle: Opaque, status: int): void {
            if (status == -2) {
                throw new Error(__file_text(handle, tslang_file_text_length(handle)));
            }
        }
    }

    // Opens the file to read ("r"), to write it anew ("w") or at its end ("a"); "+" is for both, and with "x" it must not
    // be there yet.
    function openSync<T = u8>(path: string, flags = "r"): File {
        return new File(path, flags);
    }

    // A directory that is watched: fs.watch gives one, and `using` or close() ends it. For one thread.
    class Watcher<T = int> {
        path: string;
        private handle: Opaque | null = null;

        constructor(path: string, options?: WatchOptions) {
            this.path = path + "";
            let recursive = 0;
            if (options != undefined) {
                if (options.recursive != undefined && options.recursive) {
                    recursive = 1;
                }
            }

            const handle = tslang_watch_new(path, recursive);
            if (options != undefined) {
                if (options.ignore != undefined) {
                    for (const name of options.ignore) {
                        tslang_watch_ignore(handle, name);
                    }
                }
            }

            if (tslang_watch_start(handle) != 0) {
                const message = __watch_text(handle, -1);
                tslang_watch_free(handle);
                throw new Error(message);
            }

            this.handle = handle;
        }

        // Waits for a change, and then until there was none for 50 ms, or for a second: the paths that have changed since the
        // last call, each once and sorted, from the directory on and with "/". None when nothing changes within `timeout`
        // milliseconds, and ["."] when it was too much to keep: anything may have changed then.
        changes(timeout?: number) {
            const handle = this.handle;
            if (handle == null) {
                throw new Error(`EBADF: bad file descriptor, watch '${this.path}'`);
            }

            let limit = -1;
            if (timeout != undefined) {
                limit = timeout > 0 ? __native_int(timeout) : 0;
            }

            const count = tslang_watch_wait(handle, limit);
            tslang_stop_end_wait();
            if (count < 0) {
                throw new Error(__watch_text(handle, -1));
            }

            const paths: string[] = [];
            for (let i = 0; i < count; i++) {
                paths.push(__watch_text(handle, i));
            }

            return paths;
        }

        // a second time it does nothing
        close() {
            const handle = this.handle;
            if (handle != null) {
                this.handle = null;
                tslang_watch_free(handle);
            }
        }

        [Symbol.dispose]() {
            this.close();
        }
    }

    // Watches the directory, from now on: what changes before the first changes() is kept for it.
    function watch<T = int>(path: string, options?: WatchOptions) {
        return new Watcher(path, options);
    }
}

interface SpawnSyncOptions {
    // the directory the program runs in; without it this program's
    cwd?: string;
    // All of the program's environment, [name, value] as process.env() gives it; without it this program's. Of a name
    // given twice the last counts.
    env?: [string, string][];
    // text for its stdin; bytes are spawnSync's last argument
    input?: string;
    // how long it may take, in milliseconds; then it is killed
    timeout?: number;
    // "inherit": it has this program's stdin, stdout and stderr, and nothing is captured. "pipe" is the default.
    stdio?: string;
}

// one of the outputs of a tslang_child_* handle: 0 stdout, 1 stderr
function __child_bytes<T = int>(child: Opaque, which: T): u8[] {
    const length = tslang_child_length(child, which);
    const bytes: u8[] = [];
    bytes.length = length;
    if (length > 0) {
        tslang_child_copy_to(child, which, <Opaque>Ref(bytes[0]), length);
    }

    return bytes;
}

// one of the texts of a tslang_child_* handle, as a string of its own
function __child_text<T = int>(child: Opaque, which: T): string {
    const length = tslang_child_length(child, which);
    const buffer: u8[] = [];
    buffer.length = length + 1;
    buffer[length] = 0;
    if (length > 0) {
        tslang_child_copy_to(child, which, <Opaque>Ref(buffer[0]), length);
    }

    return <string><Opaque>Ref(buffer[0]) + "";
}

// What spawnSync and spawn have in common: a program that is not started yet, and the checks of its options.
function __child_new<T = int>(command: string, args: string[], cwd?: string, env?: [string, string][]): Opaque {
    if (env != undefined) {
        for (const [name, value] of env) {
            if (name.length == 0 || name.includes("=")) {
                throw new TypeError(`"${name}" is not the name of a variable`);
            }
        }
    }

    const child = tslang_child_new(command);
    for (const arg of args) {
        tslang_child_add(child, 0, arg);
    }

    if (cwd != undefined) {
        tslang_child_add(child, 2, cwd);
    }

    if (env != undefined) {
        tslang_child_add(child, 3, "");
        for (const [name, value] of env) {
            tslang_child_add(child, 1, name + "=" + value);
        }
    }

    return child;
}

function __child_timeout<T = int>(timeout: number) {
    // !(>=), as NaN is neither
    if (!(timeout >= 1)) {
        throw new RangeError("The timeout must be 1 millisecond or more");
    }

    return __native_int(timeout);
}

function __child_inherits<T = int>(stdio: string) {
    if (stdio != "inherit" && stdio != "pipe") {
        throw new TypeError(`stdio is "pipe" or "inherit", not "${stdio}"`);
    }

    return stdio == "inherit" ? 1 : 0;
}

interface SpawnOptions {
    // as spawnSync's
    cwd?: string;
    env?: [string, string][];
    // how long it may run, in milliseconds: the first call after that kills it
    timeout?: number;
    // "inherit": it has this program's stdin, stdout and stderr. "pipe" is the default.
    stdio?: string;
    // its stderr alone: "pipe", "inherit", or "stdout" for both in one stream; without it as `stdio` says
    stderr?: string;
}

// What child_process.spawnSync gives.
class SpawnSyncResult<T = u8> {
    // `status` is what the program ended with, or -1 when it was killed: `signal` is then the signal's name ("" on
    // Windows), and `timedOut` tells whether that was for its time.
    constructor(public status: int, public signal: string, public timedOut: boolean, private out: u8[], private err: u8[]) {}

    // The output as a string, UTF-8. A string ends at its first 0, so a 0 byte ends the text there: stdoutBytes() for
    // output that is not text.
    stdout(): string {
        const count = this.out.length;
        const buffer: u8[] = [];
        buffer.length = count + 1;
        buffer[count] = 0;
        if (count > 0) {
            memcpy(<Opaque>Ref(buffer[0]), <Opaque>Ref(this.out[0]), count);
        }

        // a copy: buffer goes with this method
        return <string><Opaque>Ref(buffer[0]) + "";
    }

    stderr(): string {
        const count = this.err.length;
        const buffer: u8[] = [];
        buffer.length = count + 1;
        buffer[count] = 0;
        if (count > 0) {
            memcpy(<Opaque>Ref(buffer[0]), <Opaque>Ref(this.err[0]), count);
        }

        return <string><Opaque>Ref(buffer[0]) + "";
    }

    // a copy of the output's bytes
    stdoutBytes(): Uint8Array {
        const count = this.out.length;
        const copy: u8[] = [];
        copy.length = count;
        if (count > 0) {
            memcpy(<Opaque>Ref(copy[0]), <Opaque>Ref(this.out[0]), count);
        }

        return new Uint8Array(copy);
    }

    stderrBytes(): Uint8Array {
        const count = this.err.length;
        const copy: u8[] = [];
        copy.length = count;
        if (count > 0) {
            memcpy(<Opaque>Ref(copy[0]), <Opaque>Ref(this.err[0]), count);
        }

        return new Uint8Array(copy);
    }
}

// Other programs, by Node's name. See docs/process-fs.md.
namespace child_process {
    // Runs the program and waits for its end. No shell: it gets each argument as it is. An Error when it does not start,
    // and none for a status that is not 0. `input` is what its stdin gives it when that is not text (not one of the
    // options for the reason fetch's bytes are not, TypeScriptCompiler#2812).
    function spawnSync<T = u8>(command: string, args: string[] = [], options?: SpawnSyncOptions, input?: Uint8Array): SpawnSyncResult {
        let timeout = 0;
        let inherit = 0;
        let text = "";
        let hasText = false;
        // everything is checked before there is a handle to free
        if (options != undefined) {
            if (options.input != undefined) {
                if (input != undefined) {
                    throw new TypeError("The program has two inputs: the options' and the bytes");
                }

                // a copy: own does not let it be borrowed while the other options are used
                text = options.input + "";
                hasText = true;
            }

            if (options.timeout != undefined) {
                timeout = __child_timeout(options.timeout);
            }

            if (options.stdio != undefined) {
                inherit = __child_inherits(options.stdio);
            }
        }

        const child = options == undefined ? __child_new(command, args) : __child_new(command, args, options.cwd, options.env);

        // an empty input is one too: under "inherit" the program then does not read this one's stdin
        let started = 0;
        if (input != undefined && input.length > 0) {
            started = tslang_child_run(child, <Opaque>input.__elementRef(0), input.length, timeout, inherit);
        } else if (hasText || input != undefined) {
            started = tslang_child_run(child, <Opaque>text, text.length, timeout, inherit);
        } else {
            started = tslang_child_run(child, <Opaque>text, -1, timeout, inherit);
        }

        if (tslang_stop_pending() != 0) {
            tslang_child_free(child);
            tslang_stop_end_wait();
        }

        if (started != 0) {
            const message = __child_text(child, 3);
            tslang_child_free(child);
            throw new Error(message);
        }

        const status = tslang_child_status(child);
        const timedOut = tslang_child_timed_out(child) != 0;
        const signal = __child_text(child, 2);
        const out = __child_bytes(child, 0);
        const err = __child_bytes(child, 1);
        tslang_child_free(child);
        return new SpawnSyncResult(status, signal, timedOut, out, err);
    }

    // A program that runs: spawn gives one, and `using` or close() ends it. For one thread. Each call that waits, for
    // whatever it waits, takes the program's other output into memory meanwhile, so no full pipe stops it.
    class ChildProcess<T = u8> {
        pid = 0;
        private command: string;
        private handle: Opaque | null = null;
        // what is known once it is closed
        private lastStatus = -1;
        private lastSignal = "";
        private late = false;

        constructor(command: string, args: string[], options?: SpawnOptions) {
            this.command = command + "";
            let timeout = 0;
            let inherit = 0;
            let toStderr = 0;
            if (options != undefined) {
                if (options.timeout != undefined) {
                    timeout = __child_timeout(options.timeout);
                }

                if (options.stdio != undefined) {
                    inherit = __child_inherits(options.stdio);
                    toStderr = inherit;
                }

                if (options.stderr != undefined) {
                    if (options.stderr == "stdout") {
                        toStderr = 2;
                    } else if (options.stderr == "inherit") {
                        toStderr = 1;
                    } else if (options.stderr == "pipe") {
                        toStderr = 0;
                    } else {
                        throw new TypeError(`stderr is "pipe", "inherit" or "stdout", not "${options.stderr}"`);
                    }
                }
            }

            const child = options == undefined ? __child_new(command, args) : __child_new(command, args, options.cwd, options.env);
            if (tslang_child_start(child, inherit, toStderr, timeout) != 0) {
                const message = __child_text(child, 3);
                tslang_child_free(child);
                throw new Error(message);
            }

            this.pid = tslang_child_pid(child);
            this.handle = child;
        }

        // Returns once the program has taken all of it, or the system for it; an Error when it takes no more.
        write(bytes: Uint8Array) {
            const child = this.opened("write");
            if (bytes.length > 0) {
                const written = tslang_child_write(child, <Opaque>bytes.__elementRef(0), bytes.length);
                tslang_stop_end_wait();
                this.check(child, written);
            }
        }

        writeText(text: string) {
            const child = this.opened("write");
            const written = tslang_child_write(child, <Opaque>text, text.length);
            tslang_stop_end_wait();
            this.check(child, written);
        }

        // that was all: a program that reads its stdin sees its end
        closeStdin() {
            const child = this.handle;
            if (child != null) {
                tslang_child_close_input(child);
            }
        }

        // The next line of stdout, without its "\n" or "\r\n"; undefined at the end, and when there is none within
        // `timeout` milliseconds: see stdoutEnded. What there is of a line stays for the next call.
        readLine(timeout?: number): string | undefined {
            return this.nextLine(0, timeout);
        }

        readErrorLine(timeout?: number): string | undefined {
            return this.nextLine(1, timeout);
        }

        // whatever there is of stdout, as soon as there is any; undefined as with readLine
        read(timeout?: number): Uint8Array | undefined {
            return this.nextBytes(0, timeout);
        }

        readError(timeout?: number): Uint8Array | undefined {
            return this.nextBytes(1, timeout);
        }

        // all of stdout was read; not known before a read has come to its end
        get stdoutEnded(): boolean {
            const child = this.handle;
            return child == null || tslang_child_at_end(child, 0) != 0;
        }

        get stderrEnded(): boolean {
            const child = this.handle;
            return child == null || tslang_child_at_end(child, 1) != 0;
        }

        // Closes stdin and waits for the program's end: whether it came within `timeout` milliseconds. Its output can
        // still be read then.
        wait(timeout?: number): boolean {
            const child = this.handle;
            if (child == null) {
                return true;
            }

            tslang_child_close_input(child);
            const ended = tslang_child_wait(child, this.limit(timeout));
            tslang_stop_end_wait();
            this.check(child, ended);
            return ended != 0;
        }

        get running(): boolean {
            const child = this.handle;
            if (child == null) {
                return false;
            }

            const ended = tslang_child_wait(child, 0);
            this.check(child, ended);
            return ended == 0;
        }

        // what it ended with; -1 while it runs, and when it was killed: `signal` is then the signal's name, "" on Windows
        get status(): int {
            const child = this.handle;
            return child == null ? this.lastStatus : tslang_child_status(child);
        }

        get signal(): string {
            const child = this.handle;
            return child == null ? this.lastSignal + "" : __child_text(child, 2);
        }

        // whether it was killed as the options' timeout was up
        get timedOut(): boolean {
            const child = this.handle;
            return child == null ? this.late : tslang_child_timed_out(child) != 0;
        }

        // Sends the signal, and does not wait for the end; false when the program has ended. On Windows each ends it at once.
        kill(signal = "SIGTERM"): boolean {
            const child = this.handle;
            const sent = child == null ? 0 : tslang_child_kill(child, signal);
            if (sent < 0) {
                throw new TypeError(`"${signal}" is not the name of a signal`);
            }

            return sent == 1;
        }

        // Kills the program when it still runs. What it has written and was not read is gone. A second time it does nothing.
        close() {
            const child = this.handle;
            if (child == null) {
                return;
            }

            tslang_child_close(child);
            this.lastStatus = tslang_child_status(child);
            this.lastSignal = __child_text(child, 2);
            this.late = tslang_child_timed_out(child) != 0;
            this.handle = null;
            tslang_child_free(child);
        }

        [Symbol.dispose]() {
            this.close();
        }

        private nextLine(which: int, timeout?: number): string | undefined {
            const child = this.opened("read");
            const length = tslang_child_next(child, which, 1, this.limit(timeout));
            tslang_stop_end_wait();
            this.check(child, length);
            if (length < 0) {
                return undefined;
            }

            const buffer: u8[] = [];
            buffer.length = length + 1;
            buffer[length] = 0;
            tslang_child_take(child, which, 1, <Opaque>Ref(buffer[0]), length);
            // a copy: buffer goes with this method
            return <string><Opaque>Ref(buffer[0]) + "";
        }

        private nextBytes(which: int, timeout?: number): Uint8Array | undefined {
            const child = this.opened("read");
            const length = tslang_child_next(child, which, 0, this.limit(timeout));
            tslang_stop_end_wait();
            this.check(child, length);
            if (length <= 0) {
                return undefined;
            }

            const bytes: u8[] = [];
            bytes.length = length;
            tslang_child_take(child, which, 0, <Opaque>Ref(bytes[0]), length);
            return new Uint8Array(bytes);
        }

        // -1 waits as long as it takes
        private limit(timeout?: number): int {
            if (timeout == undefined) {
                return -1;
            }

            return timeout > 0 ? __native_int(timeout) : 0;
        }

        private opened(op: string): Opaque {
            const child = this.handle;
            if (child == null) {
                throw new Error(`EBADF: bad file descriptor, ${op} '${this.command}'`);
            }

            return child;
        }

        private check(child: Opaque, result: int) {
            if (result == -2) {
                throw new Error(__child_text(child, 3));
            }
        }
    }

    // Starts the program and returns, to write to it and to read from it while it runs. No shell, and an Error when it does
    // not start, as with spawnSync.
    function spawn<T = u8>(command: string, args: string[] = [], options?: SpawnOptions): ChildProcess {
        return new ChildProcess(command, args, options);
    }
}

// What path.parse gives: `dir` + a separator + `base`, and `base` is `name` + `ext`. `root` is "/", "C:\" or
// "\\server\share\", or "".
interface ParsedPath {
    root: string;
    dir: string;
    base: string;
    ext: string;
    name: string;
}

// What path.format takes: `dir` goes before `root`, and `base` before `name` and `ext`.
interface PathParts {
    root?: string;
    dir?: string;
    base?: string;
    ext?: string;
    name?: string;
}

// path (below), for the rules of Windows or of the others. Separators, "." and ":" are ASCII, so all of it goes by bytes.
// The results are Node's, and scripts/gen_path_cases.mjs compares.
function __path_is_separator<T = int>(p: string, i: T, windows: boolean): boolean {
    if (i >= p.length) {
        return false;
    }

    const c = p[i];
    return c == '/' || (windows && c == '\\');
}

// "C:" at its beginning
function __path_has_drive<T = int>(p: string): boolean {
    if (p.length < 2 || p[1] != ':') {
        return false;
    }

    const c = p[0];
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z');
}

// whether `name` is that of a device, which Windows has in every directory: "con", "NUL", "com1"
function __path_is_device<T = int>(name: string): boolean {
    const upper = name.toUpperCase();
    if (upper == "CON" || upper == "PRN" || upper == "AUX" || upper == "NUL") {
        return true;
    }

    if (!upper.startsWith("COM") && !upper.startsWith("LPT")) {
        return false;
    }

    const digit = upper.substring(3);
    return (digit.length == 1 && digit >= "1" && digit <= "9") || digit == "\u00B9" || digit == "\u00B2" || digit == "\u00B3";
}

// Where "\\server\share" ends, or 0 when `p` does not begin with one. `which` 0; with 1 where the server's name ends, and
// with 2 where the share's begins.
function __path_share<T = int>(p: string, which: T): int {
    if (!__path_is_separator(p, 0, true) || !__path_is_separator(p, 1, true)) {
        return 0;
    }

    let i = 2;
    while (i < p.length && !__path_is_separator(p, i, true)) {
        i++;
    }

    const server = i;
    while (__path_is_separator(p, i, true)) {
        i++;
    }

    const share = i;
    if (server == 2 || share == server || share == p.length) {
        return 0;
    }

    while (i < p.length && !__path_is_separator(p, i, true)) {
        i++;
    }

    return which == 1 ? server : which == 2 ? share : i;
}

// how much of `p` is its root, as dirname and parse have it: "/", "C:", "C:\", "\\server\share\"
function __path_root_end<T = int>(p: string, windows: boolean): int {
    if (windows) {
        const share = __path_share(p, 0);
        if (share > 0) {
            return share < p.length ? share + 1 : share;
        }

        if (__path_has_drive(p)) {
            return __path_is_separator(p, 2, true) ? 3 : 2;
        }
    }

    return __path_is_separator(p, 0, windows) ? 1 : 0;
}

// Without "." and empty names, and ".." with the name before it. Where there is none, ".." stays only when `above`.
function __path_names<T = int>(p: string, above: boolean, windows: boolean): string {
    const names: string[] = [];
    let start = 0;
    for (let i = 0; i <= p.length; i++) {
        if (i < p.length && !__path_is_separator(p, i, windows)) {
            continue;
        }

        const name = p.substring(start, i);
        start = i + 1;
        if (name == "..") {
            if (names.length > 0 && names[names.length - 1] != "..") {
                names.pop();
            } else if (above) {
                names.push("..");
            }
        } else if (name.length > 0 && name != ".") {
            names.push(name);
        }
    }

    return names.join(windows ? "\\" : "/");
}

function __path_normalize<T = int>(p: string, windows: boolean): string {
    if (p.length == 0) {
        return ".";
    }

    const separator = windows ? "\\" : "/";
    const ends = __path_is_separator(p, p.length - 1, windows);
    let absolute = __path_is_separator(p, 0, windows);
    if (p.length == 1 && !absolute) {
        return p + "";
    }

    let device = "";
    let rootEnd = absolute ? 1 : 0;
    const colon = windows ? <int>p.indexOf(":") : -1;
    if (windows) {
        const share = __path_share(p, 0);
        if (share > 0) {
            const server = p.substring(2, __path_share(p, 1));
            if (server == "." || server == "?") {
                device = "\\\\" + server;
                rootEnd = 4;
                // "\\.\con:"
                if (colon > 4 && __path_is_device(p.substring(4, colon))) {
                    device = "\\\\?\\" + p.substring(4, colon + 1);
                    rootEnd = colon + 1;
                }
            } else {
                device = "\\\\" + server + "\\" + p.substring(__path_share(p, 2), share);
                rootEnd = share;
                if (share == p.length) {
                    return device + "\\";
                }
            }
        } else if (__path_has_drive(p)) {
            absolute = __path_is_separator(p, 2, true);
            device = p.substring(0, 2);
            rootEnd = absolute ? 3 : 2;
        } else if (!absolute && colon > 0 && __path_is_device(p.substring(0, colon))) {
            device = p.substring(0, colon + 1);
            rootEnd = colon + 1;
        }
    }

    let rest = __path_names(p.substring(rootEnd), !absolute, windows);
    if (rest.length == 0 && !absolute) {
        rest = ".";
    }

    if (rest.length > 0 && ends && p.length > 1) {
        rest += separator;
    }

    // what was no drive must not become one: "a/../C:/x" is not "C:\x"
    if (colon >= 0 && !absolute && device.length == 0) {
        if (__path_has_drive(rest)) {
            return ".\\" + rest;
        }

        for (let i = colon; i < p.length; i++) {
            if (p[i] == ':' && (i == p.length - 1 || __path_is_separator(p, i + 1, true))) {
                return ".\\" + rest;
            }
        }
    }

    // Node's: without a ":" it is all but the last character that is compared, as in "NUL\"
    if (windows && __path_is_device(p.substring(0, colon >= 0 ? colon : p.length - 1))) {
        return ".\\" + device + rest;
    }

    return absolute ? device + separator + rest : device + rest;
}

function __path_join<T = int>(parts: string[], windows: boolean): string {
    let joined = "";
    // the first that is not empty
    let first = "";
    for (const part of parts) {
        if (part.length > 0) {
            if (first.length == 0) {
                first = part + "";
                joined = part + "";
            } else {
                joined += (windows ? "\\" : "/") + part;
            }
        }
    }

    if (first.length == 0) {
        return ".";
    }

    if (!windows) {
        return __path_normalize(joined, false);
    }

    // Only a first part that begins as "\\server" does makes a network path: join("/", "/a") is "\a".
    let slashes = 0;
    while (slashes < 3 && __path_is_separator(first, slashes, true)) {
        slashes++;
    }

    if (slashes != 2 || first.length == 2) {
        while (__path_is_separator(joined, slashes, true)) {
            slashes++;
        }

        if (slashes >= 2) {
            joined = "\\" + joined.substring(slashes);
        }
    }

    // the name of a device takes all that follows it, ".." too
    for (const name of joined.split("\\")) {
        const colon = <int>name.indexOf(":");
        if (colon > 0 && __path_is_device(name.substring(0, colon))) {
            return joined.replaceAll("/", "\\");
        }
    }

    return __path_normalize(joined, true);
}

function __path_resolve_posix<T = int>(parts: string[]): string {
    let resolved = "";
    for (let i = parts.length - 1; i >= 0; i--) {
        if (parts[i].length > 0) {
            resolved = parts[i] + "/" + resolved;
            if (__path_is_separator(resolved, 0, false)) {
                return "/" + __path_names(resolved, false, false);
            }
        }
    }

    // on Windows the working directory without its drive
    let cwd = process.cwd();
    if (process.platform() == "win32") {
        const slashes = cwd.replaceAll("\\", "/");
        cwd = slashes.substring(<int>slashes.indexOf("/"));
    }

    return "/" + __path_names(cwd + "/" + resolved, false, false);
}

function __path_resolve_win32<T = int>(parts: string[]): string {
    let device = "";
    let rest = "";
    let absolute = false;
    // from the last to the first, and then the working directory, until there are a drive and a root
    for (let i = parts.length - 1; i >= -1; i--) {
        let p = "";
        if (i >= 0) {
            p = parts[i] + "";
            if (p.length == 0) {
                continue;
            }
        } else {
            p = process.cwd();
            if (device.length > 0) {
                // each drive has a directory of its own, which cmd keeps in a variable
                const own = process.getEnv("=" + device);
                if (own != undefined) {
                    p = own;
                }

                if (p.substring(0, 2).toLowerCase() != device.toLowerCase() && p.length > 2 && p[2] == '\\') {
                    p = device + "\\";
                }
            }
        }

        let rooted = __path_is_separator(p, 0, true);
        let rootEnd = rooted ? 1 : 0;
        let its = "";
        const share = __path_share(p, 0);
        if (share > 0) {
            its = "\\\\" + p.substring(2, __path_share(p, 1));
            if (its == "\\\\." || its == "\\\\?") {
                rootEnd = 4;
            } else {
                its += "\\" + p.substring(__path_share(p, 2), share);
                rootEnd = share;
            }
        } else if (__path_has_drive(p)) {
            its = p.substring(0, 2);
            rooted = __path_is_separator(p, 2, true);
            rootEnd = rooted ? 3 : 2;
        }

        if (its.length > 0) {
            if (device.length == 0) {
                device = its;
            } else if (its.toLowerCase() != device.toLowerCase()) {
                // on another drive
                continue;
            }
        }

        if (!absolute) {
            rest = p.substring(rootEnd) + "\\" + rest;
            absolute = rooted;
        }

        if (absolute && device.length > 0) {
            break;
        }
    }

    const names = __path_names(rest, !absolute, true);
    const all = absolute ? device + "\\" + names : device + names;
    return all.length > 0 ? all : ".";
}

function __path_resolve<T = int>(parts: string[], windows: boolean): string {
    return windows ? __path_resolve_win32(parts) : __path_resolve_posix(parts);
}

function __path_relative<T = int>(from: string, to: string, windows: boolean): string {
    const start = __path_resolve([from + ""], windows);
    const end = __path_resolve([to + ""], windows);
    const separator = windows ? "\\" : "/";
    const a: string[] = [];
    for (const name of start.split(separator)) {
        if (name.length > 0) {
            a.push(name + "");
        }
    }

    const b: string[] = [];
    for (const name of end.split(separator)) {
        if (name.length > 0) {
            b.push(name + "");
        }
    }

    let same = 0;
    while (same < a.length && same < b.length && (a[same] == b[same] || (windows && a[same].toLowerCase() == b[same].toLowerCase()))) {
        same++;
    }

    // from one drive to another there is no way
    if (windows && same == 0) {
        return end;
    }

    const names: string[] = [];
    for (let i = same; i < a.length; i++) {
        names.push("..");
    }

    for (let i = same; i < b.length; i++) {
        names.push(b[i] + "");
    }

    return names.join(separator);
}

function __path_dirname<T = int>(p: string, windows: boolean): string {
    const root = __path_root_end(p, windows);
    let i = p.length;
    while (i > root && __path_is_separator(p, i - 1, windows)) {
        i--;
    }

    while (i > root && !__path_is_separator(p, i - 1, windows)) {
        i--;
    }

    // `i` is where the last name begins
    if (i > root) {
        // POSIX leaves it to the system what "//" is
        return !windows && i == 2 && root == 1 ? "//" : p.substring(0, i - 1);
    }

    return root > 0 ? p.substring(0, root) : ".";
}

// where the last name of `p` ends, from `start` on: the separators after it are not a part of it
function __path_name_end<T = int>(p: string, start: T, windows: boolean): int {
    let end = <int>p.length;
    while (end > start && __path_is_separator(p, end - 1, windows)) {
        end--;
    }

    return end;
}

function __path_name_start<T = int>(p: string, start: T, end: int, windows: boolean): int {
    let i = end;
    while (i > start && !__path_is_separator(p, i - 1, windows)) {
        i--;
    }

    return i;
}

function __path_basename<T = int>(p: string, suffix: string, windows: boolean): string {
    if (suffix.length > 0 && suffix == p) {
        return "";
    }

    const drive = windows && __path_has_drive(p) ? 2 : 0;
    const end = __path_name_end(p, drive, windows);
    const start = __path_name_start(p, drive, end, windows);
    const name = p.substring(start, end);
    if (suffix.length == 0 || suffix.length > p.length) {
        return name;
    }

    if (name.length < suffix.length) {
        // Node's: when the suffix is longer than the name and ends with it, the separators after the name stay
        return suffix.endsWith(name) ? p.substring(start) : name;
    }

    return name != suffix && name.endsWith(suffix) ? name.substring(0, name.length - suffix.length) : name;
}

// where the extension of `name` begins, or its length when it has none: ".a" and ".." are names without one
function __path_dot<T = int>(name: string): int {
    const dot = <int>name.lastIndexOf(".");
    return dot <= 0 || name == ".." ? <int>name.length : dot;
}

function __path_extname<T = int>(p: string, windows: boolean): string {
    const name = __path_basename(p, "", windows);
    return name.substring(__path_dot(name));
}

function __path_parse<T = int>(p: string, windows: boolean): ParsedPath {
    const root = __path_root_end(p, windows);
    const end = __path_name_end(p, root, windows);
    const start = __path_name_start(p, root, end, windows);
    const base = p.substring(start, end);
    // Node's: of "/.." the name is "." and the extension "." too, though extname gives none
    const dot = !windows && root == 1 && start == 1 && base == ".." ? 1 : __path_dot(base);
    const name = base.substring(0, dot);
    const ext = base.substring(dot);
    const dir = start > root ? p.substring(0, start - 1) : p.substring(0, root);
    return { root: p.substring(0, root), dir: dir, base: base, ext: ext, name: name };
}

function __path_format<T = int>(parts: PathParts, windows: boolean): string {
    let root = "";
    let dir = "";
    let base = "";
    if (parts.root != undefined) {
        root = parts.root + "";
    }

    if (parts.dir != undefined) {
        dir = parts.dir + "";
    }

    if (parts.base != undefined) {
        base = parts.base + "";
    }

    if (dir.length == 0) {
        dir = root + "";
    }

    if (base.length == 0) {
        if (parts.name != undefined) {
            base = parts.name + "";
        }

        if (parts.ext != undefined) {
            if (parts.ext.length > 0) {
                base += (parts.ext.startsWith(".") ? "" : ".") + parts.ext;
            }
        }
    }

    if (dir.length == 0) {
        return base;
    }

    return dir == root ? dir + base : dir + (windows ? "\\" : "/") + base;
}

function __path_on_windows<T = int>(): boolean {
    return process.platform() == "win32";
}

// Paths as text, by Node's names and with its results: join, resolve, dirname and so on, by the rules of the system the
// program runs on. path.posix and path.win32 have those of one system everywhere. Only the working directory is read. A
// program's own `path` comes before this one. See docs/process-fs.md.
namespace path {
    // the separator, "/" or "\"
    function sep<T = int>(): string {
        return __path_on_windows() ? "\\" : "/";
    }

    // what is between the directories of the PATH, ":" or ";"
    function delimiter<T = int>(): string {
        return __path_on_windows() ? ";" : ":";
    }

    // the parts with separators between them, normalized
    function join<T = int>(...parts: string[]): string {
        return __path_join(parts, __path_on_windows());
    }

    // The absolute path the parts lead to, each from the one before it, and the first from the working directory.
    function resolve<T = int>(...parts: string[]): string {
        return __path_resolve(parts, __path_on_windows());
    }

    // without ".", ".." and doubled separators, as far as the text tells: symbolic links are not followed
    function normalize<T = int>(p: string): string {
        return __path_normalize(p, __path_on_windows());
    }

    // the way from one path to the other
    function relative<T = int>(from: string, to: string): string {
        return __path_relative(from, to, __path_on_windows());
    }

    function isAbsolute<T = int>(p: string): boolean {
        return __path_is_separator(p, 0, __path_on_windows()) || (__path_on_windows() && __path_has_drive(p) && __path_is_separator(p, 2, true));
    }

    // all but the last name
    function dirname<T = int>(p: string): string {
        return __path_dirname(p, __path_on_windows());
    }

    // the last name, without `suffix` when it ends with it
    function basename<T = int>(p: string, suffix = ""): string {
        return __path_basename(p, suffix, __path_on_windows());
    }

    // the last name's end from its last "." on; "" for a name that only begins with one
    function extname<T = int>(p: string): string {
        return __path_extname(p, __path_on_windows());
    }

    function parse<T = int>(p: string): ParsedPath {
        return __path_parse(p, __path_on_windows());
    }

    // a path of what parse gives, or of some of it
    function format<T = int>(parts: PathParts): string {
        return __path_format(parts, __path_on_windows());
    }

    // the rules of every system but Windows
    namespace posix {
        function sep<T = int>(): string {
            return "/";
        }

        function delimiter<T = int>(): string {
            return ":";
        }

        function join<T = int>(...parts: string[]): string {
            return __path_join(parts, false);
        }

        function resolve<T = int>(...parts: string[]): string {
            return __path_resolve(parts, false);
        }

        function normalize<T = int>(p: string): string {
            return __path_normalize(p, false);
        }

        function relative<T = int>(from: string, to: string): string {
            return __path_relative(from, to, false);
        }

        function isAbsolute<T = int>(p: string): boolean {
            return __path_is_separator(p, 0, false);
        }

        function dirname<T = int>(p: string): string {
            return __path_dirname(p, false);
        }

        function basename<T = int>(p: string, suffix = ""): string {
            return __path_basename(p, suffix, false);
        }

        function extname<T = int>(p: string): string {
            return __path_extname(p, false);
        }

        function parse<T = int>(p: string): ParsedPath {
            return __path_parse(p, false);
        }

        function format<T = int>(parts: PathParts): string {
            return __path_format(parts, false);
        }
    }

    // the rules of Windows
    namespace win32 {
        function sep<T = int>(): string {
            return "\\";
        }

        function delimiter<T = int>(): string {
            return ";";
        }

        function join<T = int>(...parts: string[]): string {
            return __path_join(parts, true);
        }

        function resolve<T = int>(...parts: string[]): string {
            return __path_resolve(parts, true);
        }

        function normalize<T = int>(p: string): string {
            return __path_normalize(p, true);
        }

        function relative<T = int>(from: string, to: string): string {
            return __path_relative(from, to, true);
        }

        function isAbsolute<T = int>(p: string): boolean {
            return __path_is_separator(p, 0, true) || (__path_has_drive(p) && __path_is_separator(p, 2, true));
        }

        function dirname<T = int>(p: string): string {
            return __path_dirname(p, true);
        }

        function basename<T = int>(p: string, suffix = ""): string {
            return __path_basename(p, suffix, true);
        }

        function extname<T = int>(p: string): string {
            return __path_extname(p, true);
        }

        function parse<T = int>(p: string): ParsedPath {
            return __path_parse(p, true);
        }

        function format<T = int>(parts: PathParts): string {
            return __path_format(parts, true);
        }
    }
}

// `count` bytes as lower case hex
function __crypto_hex<T = u8>(bytes: u8[], count: int): string {
    const digits = "0123456789abcdef";
    const text: u8[] = [];
    text.length = count * 2 + 1;
    for (let i = 0; i < count; i++) {
        const b = <int>bytes[i];
        text[i * 2] = <u8>digits.charCodeAt(b >> 4);
        text[i * 2 + 1] = <u8>digits.charCodeAt(b & 15);
    }

    text[count * 2] = 0;
    // a copy: text goes with this function
    return <string><Opaque>Ref(text[0]) + "";
}

function __crypto_random<T = u8>(count: int): u8[] {
    const bytes: u8[] = [];
    bytes.length = count;
    if (count > 0 && tslang_random_bytes(<Opaque>Ref(bytes[0]), count) != 0) {
        throw new Error("The system gives no random bytes");
    }

    return bytes;
}

// What crypto.createHash and crypto.createHmac give. Not `Hash`, as in Node: a program cannot name a class of its own as
// one of the library.
class CryptoHash<T = u8> {
    // what wrappers/crypto.cpp keeps of the data so far: an array, so that a hash never finished leaves nothing behind
    private state: u8[];
    private finished = false;

    constructor(algorithm: string, key?: string | Uint8Array) {
        const name = algorithm.toLowerCase();
        if (name != "sha256" && name != "sha-256") {
            throw new Error(`Digest method not supported: ${algorithm}`);
        }

        const state: u8[] = [];
        state.length = 240;
        const at = <Opaque>Ref(state[0]);
        if (typeof key == "string") {
            tslang_sha256_start(at, <Opaque>key, key.length);
        } else if (key instanceof Uint8Array) {
            if (key.length > 0) {
                tslang_sha256_start(at, <Opaque>key.__elementRef(0), key.length);
            } else {
                tslang_sha256_start(at, at, 0);
            }
        } else {
            tslang_sha256_start(at, at, -1);
        }

        this.state = state;
    }

    // more data: a string goes in as UTF-8. The same object, for the next call.
    update(data: string | Uint8Array): this {
        if (this.finished) {
            throw new Error("Digest already called");
        }

        if (typeof data == "string") {
            tslang_sha256_update(<Opaque>Ref(this.state[0]), <Opaque>data, data.length);
        } else if (data instanceof Uint8Array) {
            if (data.length > 0) {
                tslang_sha256_update(<Opaque>Ref(this.state[0]), <Opaque>data.__elementRef(0), data.length);
            }
        }

        return this;
    }

    // the 32 bytes; nothing can be added after it
    digest(): Uint8Array {
        return new Uint8Array(this.finish());
    }

    digestHex(): string {
        return __crypto_hex(this.finish(), 32);
    }

    private finish(): u8[] {
        if (this.finished) {
            throw new Error("Digest already called");
        }

        this.finished = true;
        const digest: u8[] = [];
        digest.length = 32;
        tslang_sha256_finish(<Opaque>Ref(this.state[0]), <Opaque>Ref(digest[0]));
        return digest;
    }
}

// Random bytes, UUIDs, SHA-256 and HMAC, by Node's names. See docs/crypto.md.
namespace crypto {
    // from the system's secure generator; an Error when it fails, and never other bytes in their place
    function randomBytes<T = u8>(count: int): Uint8Array {
        if (count < 0) {
            throw new RangeError("The number of bytes must be 0 or more");
        }

        return new Uint8Array(__crypto_random(count));
    }

    // version 4: random but for 6 bits
    function randomUUID<T = u8>(): string {
        const bytes = __crypto_random(16);
        bytes[6] = <u8>((<int>bytes[6] & 0x0F) | 0x40);
        bytes[8] = <u8>((<int>bytes[8] & 0x3F) | 0x80);
        const hex = __crypto_hex(bytes, 16);
        return hex.substring(0, 8) + "-" + hex.substring(8, 12) + "-" + hex.substring(12, 16) + "-" + hex.substring(16, 20) + "-" + hex.substring(20, 32);
    }

    // `algorithm` is "sha256"
    function createHash<T = u8>(algorithm: string): CryptoHash {
        return new CryptoHash(algorithm);
    }

    function createHmac<T = u8>(algorithm: string, key: string | Uint8Array): CryptoHash {
        return new CryptoHash(algorithm, key);
    }

    // Whether the bytes are the same, in a time that does not tell where they differ: for a signature or a token.
    function timingSafeEqual<T = u8>(a: Uint8Array, b: Uint8Array): boolean {
        if (a.length != b.length) {
            throw new RangeError("Input buffers must have the same byte length");
        }

        return a.length == 0 || tslang_equal_bytes(<Opaque>a.__elementRef(0), <Opaque>b.__elementRef(0), a.length) != 0;
    }
}

// Strings are UTF-8 already, so encoding is a copy of their bytes. UTF-8 only, as in JavaScript.
// Generic, as every class here is: a plain one would be built into the library and into every
// program, and a debug link then finds it twice. `new TextEncoder()` takes the default.
class TextEncoder<T = u8> {
    get encoding() {
        return "utf-8";
    }

    // the string's UTF-8 bytes
    encode(input = ""): Uint8Array {
        const bytes: u8[] = [];
        bytes.length = input.length;
        if (input.length > 0) {
            memcpy(<Opaque>Ref(bytes[0]), <Opaque>input, input.length);
        }

        return new Uint8Array(bytes);
    }

    // Writes as many whole characters of `source` as fit into `destination`: `read` counts them in
    // UTF-16 units, as JavaScript does (a 4-byte character is 2), `written` in bytes.
    encodeInto(source: string, destination: Uint8Array): TextEncoderEncodeIntoResult {
        const bytes = this.encode(source);
        let read = 0;
        let written = 0;
        while (written < bytes.length) {
            const lead = bytes[written];
            let size = 1;
            if (lead >= 0xF0) {
                size = 4;
            } else if (lead >= 0xE0) {
                size = 3;
            } else if (lead >= 0xC0) {
                size = 2;
            }

            if (written + size > destination.length) {
                break;
            }

            for (let i = 0; i < size; i++) {
                destination[written + i] = bytes[written + i];
            }

            written += size;
            if (size == 4) {
                read += 2;
            } else {
                read += 1;
            }
        }

        return { read: read, written: written };
    }
}

interface TextEncoderEncodeIntoResult {
    read: int;
    written: int;
}

interface TextDecoderOptions {
    fatal?: boolean;
    ignoreBOM?: boolean;
}

// UTF-8 bytes to a string, as JavaScript's TextDecoder: each ill-formed sequence becomes U+FFFD
// (the WHATWG decoder's maximal subparts), or, with `fatal`, a TypeError. A leading byte order mark
// is dropped unless `ignoreBOM`. UTF-8 only: another label is a RangeError. No `stream` option: a
// decode takes whole input. A string ends at its first 0, so a 0 byte ends the result there.
class TextDecoder<T = u8> {
    private isFatal = false;
    private keepsBOM = false;

    constructor(label = "utf-8", options?: TextDecoderOptions) {
        const name = label.trim().toLowerCase();
        if (name != "utf-8" && name != "utf8" && name != "unicode-1-1-utf-8") {
            throw new RangeError(`The encoding label provided ('${label}') is not supported`);
        }

        if (options != undefined) {
            if (options.fatal != undefined) {
                this.isFatal = options.fatal;
            }

            if (options.ignoreBOM != undefined) {
                this.keepsBOM = options.ignoreBOM;
            }
        }
    }

    get encoding() {
        return "utf-8";
    }

    get fatal() {
        return this.isFatal;
    }

    get ignoreBOM() {
        return this.keepsBOM;
    }

    decode(input?: Uint8Array): string {
        if (input == undefined) {
            return "";
        }

        const output: char[] = [];
        let start = 0;
        if (!this.keepsBOM && input.length >= 3 && input[0] == 0xEF && input[1] == 0xBB && input[2] == 0xBF) {
            start = 3;
        }

        // the WHATWG UTF-8 decoder: a sequence that is whole and well-formed is copied as it is
        let needed = 0;
        let seen = 0;
        let lower = 0x80;
        let upper = 0xBF;
        let sequenceStart = 0;
        let i = start;
        while (i < input.length) {
            const b = <int>input[i];
            if (needed == 0) {
                sequenceStart = i;
                if (b <= 0x7F) {
                    output.push(<char>b);
                } else if (b >= 0xC2 && b <= 0xDF) {
                    needed = 1;
                } else if (b >= 0xE0 && b <= 0xEF) {
                    if (b == 0xE0) lower = 0xA0;
                    if (b == 0xED) upper = 0x9F;
                    needed = 2;
                } else if (b >= 0xF0 && b <= 0xF4) {
                    if (b == 0xF0) lower = 0x90;
                    if (b == 0xF4) upper = 0x8F;
                    needed = 3;
                } else {
                    this.replacement(output);
                }

                i++;
                continue;
            }

            if (b < lower || b > upper) {
                // the sequence so far is one error, and this byte starts again
                needed = 0;
                seen = 0;
                lower = 0x80;
                upper = 0xBF;
                this.replacement(output);
                continue;
            }

            lower = 0x80;
            upper = 0xBF;
            seen++;
            i++;
            if (seen == needed) {
                for (let j = sequenceStart; j < i; j++) {
                    output.push(<char>input[j]);
                }

                needed = 0;
                seen = 0;
            }
        }

        if (needed != 0) {
            this.replacement(output);
        }

        output.push(<char>0);
        // a copy: output goes with this function
        return <string><Opaque>Ref(output[0]) + "";
    }

    private replacement(output: char[]) {
        if (this.isFatal) {
            throw new TypeError("The encoded data was not valid for encoding utf-8");
        }

        // U+FFFD
        output.push(<char>0xEF);
        output.push(<char>0xBF);
        output.push(<char>0xBD);
    }
}

// a line of a request's headers; one with a line break in it would be two
function __header_line<T = int>(name: string, value: string): string {
    const line = name + ": " + value;
    if (line.includes("\r") || line.includes("\n")) {
        throw new TypeError("A header has a line break in it");
    }

    return line + "\r\n";
}

// a number of milliseconds or bytes as the int the native side takes, the largest for more
function __native_int<T = int>(value: number): int {
    return value >= 2147483647 ? 2147483647 : <int>value;
}

// the bytes of a Response or an http.Request as a string of its own, and as an array of its own
function __body_text<T = u8>(data: u8[]): string {
    const count = data.length;
    const buffer: u8[] = [];
    buffer.length = count + 1;
    buffer[count] = 0;
    if (count > 0) {
        memcpy(<Opaque>Ref(buffer[0]), <Opaque>Ref(data[0]), count);
    }

    // a copy: buffer goes with this function
    return <string><Opaque>Ref(buffer[0]) + "";
}

function __body_copy<T = u8>(data: u8[]): u8[] {
    const count = data.length;
    const copy: u8[] = [];
    copy.length = count;
    if (count > 0) {
        memcpy(<Opaque>Ref(copy[0]), <Opaque>Ref(data[0]), count);
    }

    return copy;
}

// What fetch gives. Generic, as WebSocket is: in lib.ts a class with a Uint8Array is built into the library and
// into the program, and a debug link finds it twice.
class Response<T = u8> {
    private data: u8[];

    @keeps("headers")
    constructor(public status: int, public headers: Headers, body: string | Uint8Array) {
        const data: u8[] = [];
        if (typeof body == "string") {
            data.length = body.length;
            if (body.length > 0) {
                memcpy(<Opaque>Ref(data[0]), <Opaque>body, body.length);
            }
        } else if (body instanceof Uint8Array) {
            data.length = body.length;
            if (body.length > 0) {
                memcpy(<Opaque>Ref(data[0]), <Opaque>body.__elementRef(0), body.length);
            }
        }

        this.data = data;
    }

    get ok(): boolean {
        return this.status >= 200 && this.status < 300;
    }

    // The body as a string, UTF-8. A string ends at its first 0, so a 0 byte ends the text there: bytes() for a
    // body that is not text.
    text(): string {
        return __body_text(this.data);
    }

    // a copy of the body's bytes
    bytes(): Uint8Array {
        return new Uint8Array(__body_copy(this.data));
    }

    json(): JsonValue {
        return JsonValue.parse(this.text());
    }
}

// Sends the request and waits for all of the answer. Not `async`: see docs/fetch.md. An Error when there is no
// answer, or only a part of one.
// `timeout` is how long all of it may take, redirects and the body too, in milliseconds; without it the platform's own
// limits hold. `bytes` is a body that is not text. It is not init's `body`: a Uint8Array in the type of an object here
// is taken before its class is made, and then no program can give one (TypeScriptCompiler#2812); `any` there is refused
// under own.
function fetch<T = u8>(url: string, init?: { method?: string, headers?: [string, string][], body?: string, timeout?: number }, bytes?: Uint8Array): Response {
    let method = "GET";
    let headers = "";
    let timeout = 0;
    let text = "";
    if (init != undefined) {
        if (init.body != undefined) {
            if (bytes != undefined) {
                throw new TypeError("The request has two bodies: init's and the bytes");
            }

            text = init.body;
        }

        if (init.method != undefined) {
            method = init.method;
            if (method.includes("\r") || method.includes("\n")) {
                throw new TypeError("The method has a line break in it");
            }
        }

        if (init.headers != undefined) {
            for (const [name, value] of init.headers) {
                headers += __header_line(name, value);
            }
        }

        if (init.timeout != undefined) {
            // !(>=), as NaN is neither
            if (!(init.timeout >= 1)) {
                throw new RangeError("The timeout must be 1 millisecond or more");
            }

            timeout = __native_int(init.timeout);
        }
    }

    const r = bytes != undefined && bytes.length > 0
        ? http_request(method, url, headers, <Opaque>bytes.__elementRef(0), bytes.length, timeout)
        : http_request(method, url, headers, <Opaque>text, text.length, timeout);
    if (tslang_stop_pending() != 0) {
        http_response_free(r);
        tslang_stop_end_wait();
    }

    if (!http_response_success(r)) {
        const code = http_response_error_code(r);
        http_response_free(r);
        if (code == -2) {
            throw new Error("fetch timed out");
        }

        // the platform's own code: a WinHTTP error on Windows, a CURLcode on Linux, -1 where there
        // is no HTTP client (Android) - see docs/fetch.md
        throw new Error(`fetch failed with error ${code}`);
    }

    // an array's length is an int, and text() needs one byte more
    if (http_response_body_length(r) > 2147483646) {
        http_response_free(r);
        throw new Error("fetch failed: the body is 2 GB or more");
    }

    const status = http_response_status(r);

    const headersLength = <int>http_response_headers_length(r);
    const rawHeaders: u8[] = [];
    rawHeaders.length = headersLength + 1;
    rawHeaders[headersLength] = 0;
    if (headersLength > 0) {
        http_response_headers_copy_to(r, <string><Opaque>Ref(rawHeaders[0]), headersLength);
    }

    const length = <int>http_response_body_length(r);
    const received: u8[] = [];
    received.length = length;
    if (length > 0) {
        http_response_body_copy_to(r, <Opaque>Ref(received[0]), length);
    }

    http_response_free(r);

    return new Response(status, Headers.parse(<string><Opaque>Ref(rawHeaders[0])), new Uint8Array(received));
}

// one part of a tslang_http_server_next request: 0 the method, 1 the url, 2 the headers
function __http_text<T = int>(request: Opaque, which: T): string {
    const length = tslang_http_request_length(request, which);
    const buffer: u8[] = [];
    buffer.length = length + 1;
    buffer[length] = 0;
    if (length > 0) {
        tslang_http_request_copy_to(request, which, <Opaque>Ref(buffer[0]), length);
    }

    // a copy: buffer goes with this function
    return <string><Opaque>Ref(buffer[0]) + "";
}

// An HTTP server. See docs/http-server.md.
namespace http {
    interface ServerOptions {
        // 0, or none: a free one, which server.port tells
        port?: int;
        // "127.0.0.1" when not given: this computer only. "0.0.0.0" is for others too.
        host?: string;
        // how many handlers run at the same time; 1 when not given
        threads?: int;
        // milliseconds for a request to arrive, and for a client to take a part of the answer; 30000 when not given
        timeout?: number;
        // bytes; 16 MB when not given
        maxBody?: number;
    }

    // What a client asks for.
    class Request<T = u8> {
        @keeps("method", "url", "headers", "data")
        constructor(public method: string, public url: string, public headers: Headers, private data: u8[]) {}

        // The body as a string, UTF-8. A string ends at its first 0: bytes() for a body that is not text.
        text(): string {
            return __body_text(this.data);
        }

        // a copy of the body's bytes
        bytes(): Uint8Array {
            return new Uint8Array(__body_copy(this.data));
        }

        // the body as JSON; a SyntaxError if it is not
        json(): JsonValue {
            return JsonValue.parse(this.text());
        }
    }

    // Listens from its constructor on, and answers in run(). A constructor and not a function like Node's createServer: an
    // arrow given to a generic function does not compile when it gives a Response (TypeScriptCompiler#2870).
    class Server<T = u8> {
        port: int = 0;
        // What a handler threw, on the thread it ran on. None set: it is printed to stderr. The client gets a 500 either way.
        onerror: (e: ErrorEvent) => void;
        private handle: Opaque;
        private threads: int = 1;

        // -mm=own: the server keeps the handler, so the caller gives it up
        @keeps("handler")
        constructor(private handler: (request: Request) => Response, options?: ServerOptions) {
            let host = "127.0.0.1";
            let port = 0;
            let timeout = 30000;
            let maxBody = 16777216;
            if (options != undefined) {
                if (options.port != undefined) {
                    port = options.port;
                    if (port < 0 || port > 65535) {
                        throw new RangeError("The port must be from 0 to 65535");
                    }
                }

                if (options.host != undefined) {
                    host = options.host + "";
                }

                if (options.threads != undefined) {
                    this.threads = options.threads;
                    if (this.threads < 1) {
                        throw new RangeError("The server needs 1 thread or more");
                    }
                }

                if (options.timeout != undefined) {
                    // !(>=), as NaN is neither
                    if (!(options.timeout >= 1)) {
                        throw new RangeError("The timeout must be 1 millisecond or more");
                    }

                    timeout = __native_int(options.timeout);
                }

                if (options.maxBody != undefined) {
                    if (!(options.maxBody >= 0)) {
                        throw new RangeError("maxBody must be 0 or more");
                    }

                    // an array's length is an int, and text() needs one byte more
                    maxBody = options.maxBody >= 2147483646 ? 2147483646 : <int>options.maxBody;
                }
            }

            this.onerror = (e: ErrorEvent) => {
                console.error(`http.Server: a handler threw: ${e.message}`);
            };
            this.handle = tslang_http_server_new(host, port, timeout, maxBody);
            this.port = tslang_http_server_port(this.handle);
            if (this.port < 0) {
                let why = "the system refused";
                if (this.port == -1) {
                    why = "the port is in use";
                } else if (this.port == -2) {
                    why = "not allowed";
                } else if (this.port == -3) {
                    why = "no such address on this computer";
                }

                throw new Error(`Cannot listen on ${host}:${port}: ${why}`);
            }
        }

        // Answers requests until close(), or until process.untilStopped is stopped. With `threads` above 1 the handler runs on several at once, this one among them.
        run(): void {
            // -mm=rc: all of them take and drop references to what the handler captured, so the counts change atomically
            // from here on (erased under the other models)
            Shared.share(this);
            const self = <Opaque>this;
            const others: ThreadHandle<int>[] = [];
            for (let i = 1; i < this.threads; i++) {
                others.push(Thread.spawn((): int => {
                    const server = <Server>self;
                    server.answerAll();
                    return 0;
                }));
            }

            this.answerAll();
            for (const other of others) {
                other.join();
            }
        }

        // Ends run(), from a handler or from another thread. A request that a handler has is still answered.
        close(): void {
            tslang_http_server_close(this.handle);
        }

        private answerAll(): void {
            while (true) {
                const native = tslang_http_server_next(this.handle);
                if (native == null) {
                    return;
                }

                this.answer(native);
            }
        }

        // What came more than once is joined with ", ", as in Node. Headers.parse, for fetch, keeps the last one.
        private headersOf(raw: string): Headers {
            const headers = new Headers();
            for (const line of raw.split("\r\n")) {
                const colon = line.indexOf(":");
                if (colon > 0) {
                    headers.append(line.substring(0, colon), line.substring(colon + 1).trim());
                }
            }

            return headers;
        }

        private answer(native: Opaque): void {
            let status = 500;
            let headers = "";
            let body = new Uint8Array(0);
            try {
                const count = tslang_http_request_length(native, 3);
                const data: u8[] = [];
                data.length = count;
                if (count > 0) {
                    tslang_http_request_copy_to(native, 3, <Opaque>Ref(data[0]), count);
                }

                const request = new Request(__http_text(native, 0), __http_text(native, 1), this.headersOf(__http_text(native, 2)), data);
                const response = this.handler(request);
                if (response.status < 200 || response.status > 599) {
                    throw new RangeError(`${response.status} is no status of an answer`);
                }

                // the status last: what throws before it leaves 500
                const lines = response.headers.toRawString();
                body = response.bytes();
                headers = lines;
                status = response.status;
            } catch (e) {
                this.onerror(new ErrorEvent(e instanceof Error ? `${(<Error>e).message}` : `${e}`));
            }

            if (body.length > 0) {
                tslang_http_request_answer(this.handle, native, status, headers, <Opaque>body.__elementRef(0), body.length);
            } else {
                tslang_http_request_answer(this.handle, native, status, headers, native, 0);
            }
        }
    }
}

interface WebSocketInit {
    // the subprotocols the program speaks, the one it likes best first; the server picks one or none
    protocols?: string[];
    // more headers for the handshake, as fetch takes them: Authorization, Cookie, ...
    headers?: [string, string][];
    // how long connect may take, in milliseconds; without it the platform's own limits hold
    timeout?: number;
    // The longest message to take, in bytes. A longer one ends the connection (close code 1009), and receive
    // throws. Without it 2 GB, the most an array holds.
    maxMessageSize?: number;
}

// A message WebSocket.receive gives: text or bytes, as its sender sent it.
class WebSocketMessage<T = u8> {
    constructor(public isBinary: boolean, private data: u8[]) {}

    // The message as a string, UTF-8. A string ends at its first 0, so a 0 byte ends the text there.
    text(): string {
        const count = this.data.length;
        const buffer: u8[] = [];
        buffer.length = count + 1;
        buffer[count] = 0;
        if (count > 0) {
            memcpy(<Opaque>Ref(buffer[0]), <Opaque>Ref(this.data[0]), count);
        }

        // a copy: buffer goes with this method
        return <string><Opaque>Ref(buffer[0]) + "";
    }

    bytes(): Uint8Array {
        const count = this.data.length;
        const copy: u8[] = [];
        copy.length = count;
        if (count > 0) {
            memcpy(<Opaque>Ref(copy[0]), <Opaque>Ref(this.data[0]), count);
        }

        return new Uint8Array(copy);
    }
}

// one of the texts of a tslang_ws_* handle (wrappers/websocket.h), as a string of its own
function __ws_text<T = int>(handle: Opaque, which: T): string {
    const length = tslang_ws_text_length(handle, which);
    const buffer: u8[] = [];
    buffer.length = length + 1;
    buffer[length] = 0;
    if (length > 0) {
        tslang_ws_text_copy_to(handle, which, <Opaque>Ref(buffer[0]), length);
    }

    return <string><Opaque>Ref(buffer[0]) + "";
}

// A WebSocket client that blocks, as fetch does: connect returns once the server has agreed, and receive
// waits for the next message. No events, so not JavaScript's WebSocket; `new WebSocket` is left for one.
// Close it, or declare it with `using`. For one thread at a time. See docs/websocket.md.
class WebSocket<T = u8> {
    // null once the connection is gone
    private handle: Opaque | null = null;
    private lost = false;
    // what the last tslang_ws_receive answered
    private kind: int = 0;
    // the subprotocol the server picked, "" for none
    protocol: string = "";
    // How the connection ended, 0 and "" while it is open: the code and the reason of the server's close
    // frame, 1005 for a frame without a code, 1006 for a connection that ended without a frame.
    closeCode: int = 0;
    closeReason: string = "";

    // for WebSocket.connect
    constructor(handle: Opaque) {
        this.handle = handle;
        this.protocol = __ws_text(handle, 1);
    }

    // An Error when there is no connection or the server does not agree to a WebSocket.
    static connect(url: string, init?: WebSocketInit): WebSocket {
        const scheme = url.substring(0, 6).toLowerCase();
        if (!scheme.startsWith("ws://") && scheme != "wss://") {
            throw new SyntaxError(`'${url}' is not a WebSocket URL: ws:// or wss://`);
        }

        let headers = "";
        let timeout = 0;
        let maxMessage = 2147483647;
        if (init != undefined) {
            if (init.timeout != undefined) {
                // !(>=), as NaN is neither
                if (!(init.timeout >= 1)) {
                    throw new RangeError("The timeout must be 1 millisecond or more");
                }

                timeout = __native_int(init.timeout);
            }

            if (init.maxMessageSize != undefined) {
                if (!(init.maxMessageSize >= 1)) {
                    throw new RangeError("maxMessageSize must be 1 byte or more");
                }

                maxMessage = __native_int(init.maxMessageSize);
            }

            if (init.headers != undefined) {
                for (const [name, value] of init.headers) {
                    headers += __header_line(name, value);
                }
            }

            if (init.protocols != undefined && init.protocols.length > 0) {
                headers += __header_line("Sec-WebSocket-Protocol", init.protocols.join(", "));
            }
        }

        const handle = tslang_ws_connect(url, headers, timeout, maxMessage);
        if (tslang_stop_pending() != 0) {
            tslang_ws_free(handle);
            tslang_stop_end_wait();
        }

        const code = tslang_ws_error(handle);
        if (code != 0) {
            const status = tslang_ws_status(handle);
            const failure = tslang_ws_failure(handle);
            tslang_ws_free(handle);
            if (failure == 1) {
                throw new Error("WebSocket connect timed out");
            }

            if (status != 0 && status != 101) {
                throw new Error(`WebSocket connect failed: the server answered ${status}`);
            }

            // the platform's own code, as fetch gives it
            throw new Error(`WebSocket connect failed with error ${code}`);
        }

        return new WebSocket(handle);
    }

    get isOpen(): boolean {
        return this.handle != null;
    }

    // sends a text message
    send(text: string): void {
        this.sendMessage(<Opaque>text, text.length, 0);
    }

    // sends a binary message
    sendBytes(bytes: Uint8Array): void {
        if (bytes.length == 0) {
            const empty = "";
            this.sendMessage(<Opaque>empty, 0, 1);
            return;
        }

        this.sendMessage(<Opaque>bytes.__elementRef(0), bytes.length, 1);
    }

    // Waits for the next message, up to `timeout` milliseconds (none: as long as it takes). null once the
    // connection is closed, by either side, and when the time is up: isOpen tells which. An Error when the
    // connection was lost instead. A message that has come in part when the time is up is not lost.
    receive(timeout?: number): WebSocketMessage | null {
        let wait = -1;
        if (timeout != undefined) {
            wait = timeout > 0 ? __native_int(timeout) : 0;
        }

        return this.waitMessage(wait) ? this.takeMessage() : null;
    }

    // whether there is a message, for takeMessage; -1 waits as long as it takes
    private waitMessage(timeout: int): boolean {
        const handle = this.handle;
        if (handle == null) {
            if (this.lost) {
                throw new Error("The WebSocket connection was lost");
            }

            return false;
        }

        this.kind = tslang_ws_receive(handle, timeout);
        tslang_stop_end_wait();
        if (this.kind < 0) {
            const code = tslang_ws_error(handle);
            const failure = tslang_ws_failure(handle);
            this.lost = true;
            this.release(handle);
            if (failure == 2) {
                throw new Error("WebSocket receive failed: a message longer than maxMessageSize");
            }

            throw new Error(`WebSocket receive failed with error ${code}`);
        }

        if (this.kind == 0) {
            this.release(handle);
        }

        return this.kind == 1 || this.kind == 2;
    }

    // the message tslang_ws_receive left
    private takeMessage(): WebSocketMessage {
        return new WebSocketMessage(this.kind == 2, this.takeData());
    }

    private takeData(): u8[] {
        const count = tslang_ws_text_length(this.handle, 0);
        const data: u8[] = [];
        data.length = count;
        if (count > 0) {
            tslang_ws_text_copy_to(this.handle, 0, <Opaque>Ref(data[0]), count);
        }

        return data;
    }

    // Tells the server, and waits for its answer, 10 seconds at most; messages still on their way are
    // dropped. `code` is 1000 or 3000 to 4999, `reason` 123 bytes at most. Closing again does nothing.
    close(code = 1000, reason = ""): void {
        if (code != 1000 && (code < 3000 || code > 4999)) {
            throw new RangeError(`The close code must be 1000 or 3000 to 4999, not ${code}`);
        }

        if (reason.length > 123) {
            throw new RangeError("The close reason must be 123 bytes at most");
        }

        const handle = this.handle;
        if (handle == null) {
            return;
        }

        tslang_ws_close(handle, code, reason, reason.length);
        this.release(handle);
    }

    // The messages from here on, until the connection is closed; as receive(), it throws when it is lost.
    // Leaving the loop leaves the connection open.
    @borrows("this")
    *[Symbol.iterator](): Iterator<WebSocketMessage> {
        while (this.waitMessage(-1)) {
            yield this.takeMessage();
        }
    }

    [Symbol.dispose]() {
        this.close();
    }

    private sendMessage(bytes: Opaque, count: int, binary: int): void {
        const handle = this.handle;
        if (handle == null) {
            throw new Error("The WebSocket is not open");
        }

        if (tslang_ws_send(handle, bytes, count, binary) != 0) {
            const code = tslang_ws_error(handle);
            this.lost = true;
            this.release(handle);
            throw new Error(`WebSocket send failed with error ${code}`);
        }
    }

    private release(handle: Opaque): void {
        this.closeCode = tslang_ws_close_code(handle);
        this.closeReason = __ws_text(handle, 2);
        this.handle = null;
        tslang_ws_free(handle);
    }
}

// The compiler takes `Promise<T>` as T: an async function returns its value, and `await` gives the
// value back once the expression has run. So a promise here is the value itself, already settled,
// and these are the functions over such values. A rejected promise is a thrown exception. There is
// no `then`: a value has no methods. Each is generic, as `isLockFree` is above.
// the type of the values an iterable gives: an array's, a string's, a Set's or a generator's element
type __PromiseElement<I> = I extends Iterable<infer E> ? E : never;

namespace Promise {
    // with no value: a settled promise of nothing, for `await Promise.resolve()`
    function resolve<T = undefined>(value?: T): T {
        return value;
    }

    // throws the reason: what awaiting a rejected promise does. The reason keeps its own type, so a
    // `catch (e: Error)` catches an Error. With no reason it throws undefined, as JavaScript does
    // (in an any: undefined itself can't be thrown).
    function reject<T = never, R = Error>(reason?: R): T {
        if (reason === undefined) {
            const nothing: any = undefined;
            throw nothing;
        }

        throw reason;
    }

    // Each takes any iterable, as in JavaScript - an array, a Set, a generator (TypeScriptCompiler#1910) - its values
    // read in order by for...of. __PromiseElement is the type of its values.

    // the values, in order: every one has already settled. A new array, as in JavaScript: under
    // -mm=own the result then owns its elements and can leave an `await`, which the argument cannot.
    function all<I>(values: I): __PromiseElement<I>[] {
        const results: __PromiseElement<I>[] = [];
        for (const value of values) {
            results.push(value);
        }

        return results;
    }

    // the first value: it settled first
    function race<I>(values: I): __PromiseElement<I> {
        for (const value of values) {
            return value;
        }

        throw new Error("Promise.race of no values never settles");
    }

    // the first value: none of them was rejected
    function any<I>(values: I): __PromiseElement<I> {
        for (const value of values) {
            return value;
        }

        throw new Error("All promises were rejected");
    }

    // every value as fulfilled: a rejection would have thrown before the array was built
    function allSettled<I>(values: I): PromiseFulfilledResult<__PromiseElement<I>>[] {
        const results: PromiseFulfilledResult<__PromiseElement<I>>[] = [];
        for (const value of values) {
            results.push({ status: "fulfilled", value: value });
        }

        return results;
    }
}

// `p.then(f)`, `p.catch(f)`, `p.finally(f)` of a promise, which is its value, already settled (GitHub #1144):
// `then` gives the value to f at once and is what f returns; a rejected promise has thrown already, so
// `catch` has nothing to catch and is the value; `finally` runs f and is the value. Unlike JavaScript,
// f runs at the call, before the code after it. A value's own `then` wins over these. `catch` and
// `finally` are reserved words, no function's name: the compiler looks `p.catch` up as `__catch`.
// (`p.then(f, onRejected)`: a promise that is a value was not rejected, so onRejected is never called, TypeScriptCompiler#1914)
function then<T, R>(this: T, onFulfilled: (value: T) => R, onRejected?: (reason: any) => any): R {
    return onFulfilled(this);
}

function __catch<T>(this: T, onRejected: (reason: any) => void): T {
    return this;
}

function __finally<T>(this: T, onFinally: () => void): T {
    onFinally();
    return this;
}

// JSON.stringify, over __JsonText (src/lib.ts, with JSON.parse). Generic: it is told what it was given by
// the type each call is made with. An object literal's or a tuple's fields are walked by `for...in`, which
// the compiler makes for each field of the type; a class goes by its `toJSON()` if it has one, else by its fields.
namespace JSON {
    // Writes a value. W: a signature is read before lib.ts declares __JsonText, a default type
    // only when the function is used. An else chain: code after an `if` the type settles is still
    // compiled for that type, and a null cannot be cast to a number.
    function writeValue<T, W = __JsonText>(out: W, value: T): void {
        // an `any` met inside (an element of an `any[]`, a field): its kind is known at run time only, and `any`
        // keeps the arrays and objects it is inside of. Taken by its run-time kind here, a self-holding `any[]` recursed
        // until the stack ran out (TypeScriptCompiler#1895)
        if (__MEMORY_MODEL__ == "own") {
            writeKnown(out, value);
        } else {
            // (no else: the code of one is made even where the test is true for the type)
            if (__fits<string, __KnownToJson<T>>("")) {
                writeKnown(out, value);
                return;
            }

            out.any(<any>value, false);
        }
    }

    // What writes the object an interface value holds, by that object's own type: `__read_held_object` gives it the
    // object only, so where it is written comes after (it was a variable of the program, and two threads wrote each
    // other's: #274)
    function heldWriter<T, W = __JsonText>(value: T): (out: W) => void {
        return (out: W) => { writeHeld(out, value); };
    }

    // undefined where the type of the object is not known here (`__read_held_object` throws a TypeError then)
    function writerOfHeld<T, W = __JsonText>(value: T): ((out: W) => void) | undefined {
        try {
            return __read_held_object<(out: W) => void>(value, heldWriter);
        } catch (e) {
            return undefined;
        }
    }

    function writeHeld<T, W = __JsonText>(out: W, value: T): void {
        // (a class: writeKnown looks for it among the objects it is inside of)
        if (typeof value == "object") {
            // one of the objects it is inside of again: a circular structure, as `any` says of it
            const deep = out.deep();
            if (deep) {
                out.enter(<any>value);
            }

            writeValue(out, value);
            if (deep) {
                out.leave();
            }
        } else {
            writeValue(out, value);
        }
    }

    function writeKnown<T, W = __JsonText>(out: W, value: T): void {
        // (`value` by its own type: in the branch of a `typeof` it may have its kind only)
        const given: T = value;
        if (typeof value == "string") {
            // (a null of it: an invalid Date's toJSON, TypeScriptCompiler#1748)
            if (given === null) {
                out.none();
            } else {
                out.quoted(<string>value);
            }
        } else if (typeof value == "boolean") {
            out.bool(<boolean>value);
        } else if (typeof value == "null") {
            out.none();
        } else if (typeof value == "undefined") {
            out.none();
        } else if (typeof value == "array") {
            if (given === null) {
                out.none();
            } else {
                out.begin(false);
                for (const element of value) {
                    out.item();
                    writeValue(out, element);
                }

                out.end(false);
            }
        } else if (typeof value == "class") {
            if (given === null) {
                out.none();
            } else if (value instanceof ObjectDictionary) {
                // (of a union, `string | Record<string, number>`, its object: a union has no fields to walk,
                // TypeScriptCompiler#2118)
                writeDictionary(out, <__ObjectMember<T>>given!);
            } else {
                if (value instanceof JsonValue) {
                    (<JsonValue>value).write(out);
                    return;
                }

                // (a Map or a Set: {}, TypeScriptCompiler#1957)
                if (__fits<string, __JsonAsEmpty<T>>("")) {
                    writeEmpty(out);
                    return;
                }

                if (__MEMORY_MODEL__ == "own") {
                    if ("toJSON" in value) {
                        writeGivenJson(out, value.toJSON());
                    } else {
                        writeFields(out, <__ObjectMember<T>>given!);
                    }
                } else {
                    // one of the objects it is inside of again: a circular structure (TypeScriptCompiler#1895). What
                    // toJSON() gives may be the object itself, and no deeper
                    if ("toJSON" in value) {
                        out.enter(<any>given);
                        writeGivenJson(out, value.toJSON());
                        out.leave();
                    } else if (out.deep()) {
                        out.enter(<any>given);
                        writeFields(out, <__ObjectMember<T>>given!);
                        out.leave();
                    } else {
                        writeFields(out, <__ObjectMember<T>>given!);
                    }
                }
            }
        } else if (typeof value == "interface") {
            if (__MEMORY_MODEL__ == "own") {
                // (which reads no `any` by key)
                throw new TypeError("JSON.stringify of an interface value is not supported under -mm=own");
            } else {
                // the object it holds, written by that object's own type where the program knows it - it made the
                // object a value of the interface: its fields are read as fields. Read by its keys at run time, as
                // an `any` is, each key and each field was boxed, and an array of interface values was written ten
                // times slower than one of the same objects by a type alias (TypeScriptCompiler#2593). An object
                // made elsewhere (another module) is still read by its keys
                const writer = writerOfHeld<T, W>(given);
                if (writer) {
                    writer(out);
                } else {
                    out.any(<any>value, false);
                }
            }
        } else if (typeof value == "function") {
            out.none();
        } else if (typeof value == "tuple") {
            if (value === undefined) {
                out.none();
            } else {
                // an object literal's own toJSON() (`{ x: 1, toJSON() { return { x: this.x }; } }`): what it gives, as a
                // class's (it was left out, and the object written as {}, TypeScriptCompiler#1956)
                if (__fits<string, __HasToJSON<T>>("")) {
                    writeGivenJson(out, value!.toJSON());
                    return;
                }

                writeFields(out, value!);
            }
        } else if (typeof value == "object") {
            // (`{ a: number } | null` is "object" when it is null too, TypeScriptCompiler#1734)
            if (value === null || value === undefined) {
                out.none();
            } else {
                // an object literal's own toJSON() (`{ x: 1, toJSON() { return { x: this.x }; } }`): what it gives, as a
                // class's (it was left out, and the object written as {}, TypeScriptCompiler#1956)
                if (__fits<string, __HasToJSON<T>>("")) {
                    writeGivenJson(out, value!.toJSON());
                    return;
                }

                // (a union of an array and an object has the object here, an array was taken above, TypeScriptCompiler#2118.
                // No else: the code of one is made even where the test is true for the type)
                if (__fits<string, __HoldsNoArray<T>>("")) {
                    writeFields(out, value!);
                    return;
                }

                if (__fits<string, __HoldsArrayAndObject<T>>("")) {
                    writeFields(out, <__ObjectMember<T>>given!);
                    return;
                }

                out.none();
            }
        } else if (typeof value == "bigint") {
            throw new TypeError("JSON.stringify cannot serialize a BigInt");
        } else if (typeof value == "number") {
            out.num(<number>value);
        } else {
            out.none();
        }
    }

    // An object literal or a tuple. `for...in` is made for each of its fields, `key` a literal, so
    // `value[key]` is that field with its own type. A tuple of unnamed fields ("0", "1", ...) is an array,
    // as in JavaScript; a function or an undefined field is left out of an object, and is null in an array.
    function writeFields<T, W = __JsonText>(out: W, value: T): void {
        // (a Map or a Set, one of several in an array: {}, TypeScriptCompiler#2231)
        if (__fits<string, __JsonHasFields<T>>("")) {
            writeEachField(out, value);
            return;
        }

        writeEmpty(out);
    }

    // its keys are what was put in: all of an object, "0" among them too
    function writeDictionary<T, W = __JsonText>(out: W, value: T): void {
        // (a Map and a Set in one array: this is made for the two of them)
        if (__fits<string, __JsonHasFields<T>>("")) {
            writeEntries(out, value);
            return;
        }

        writeEmpty(out);
    }

    function writeEntries<T, W = __JsonText>(out: W, value: T): void {
        const deep = __MEMORY_MODEL__ != "own" && out.deep();
        if (deep) {
            out.enter(<any>value);
        }

        out.begin(true);
        for (const key in value) {
            const member = value[key];
            if (typeof member == "function" || member === undefined) {
                continue;
            }

            out.key(key);
            writeValue(out, member!);
        }


        out.end(true);
        if (deep) {
            out.leave();
        }
    }

    // what a toJSON() gave: written as it is, not asked for its own toJSON() again, as in JavaScript (one that returned
    // the object itself was a circular structure)
    function writeGivenJson<T, W = __JsonText>(out: W, value: T): void {
        if (__MEMORY_MODEL__ == "own") {
            writeGivenKnown(out, value);
        } else {
            // (`toJSON(): object`: what it gave is known at run time only, and its fields were not found: {}, TypeScriptCompiler#3084)
            if (__fits<string, __KnownToJson<T>>("")) {
                writeGivenKnown(out, value);
                return;
            }

            out.any(<any>value, true);
        }
    }

    function writeGivenKnown<T, W = __JsonText>(out: W, value: T): void {
        if (__fits<string, __HasToJSON<T>>("")) {
            if (value === null || value === undefined) {
                out.none();
            } else if (value instanceof JsonValue) {
                writeValue(out, value);
            } else {
                writeFields(out, value!);
            }

            return;
        }

        writeValue(out, value);
    }

    function writeEmpty<W = __JsonText>(out: W): void {
        out.begin(true);
        out.end(true);
    }

    function writeEachField<T, W = __JsonText>(out: W, value: T): void {
        if ("0" in value) {
            out.begin(false);
            for (const key in value) {
                out.item();
                if (typeof value[key] == "function" || typeof value[key] == "null" || typeof value[key] == "undefined" || value[key] === undefined) {
                    out.none();
                } else {
                    writeValue(out, value[key]!);
                }
            }

            out.end(false);
        } else {
            out.begin(true);
            for (const key in value) {
                if (typeof value[key] == "function") {
                    // left out
                } else if (typeof value[key] == "null") {
                    out.key(key);
                    out.none();
                } else if (typeof value[key] == "undefined") {
                    // left out: a field of type undefined, settled by its type, so the `!` below (never) is not
                    // compiled for it (TypeScriptCompiler#1805)
                } else if (value[key] === undefined) {
                    // left out
                } else {
                    out.key(key);
                    writeValue(out, value[key]!);
                }
            }

            out.end(true);
        }
    }

    // up to 10 of them, as in JavaScript
    function indent<S>(space: S): string {
        if (typeof space == "string") {
            return (<string>space).substring(0, 10);
        } else {
            let result = "";
            for (let i = 0; i < 10 && i < <number>space; i++) {
                result += " ";
            }

            return result;
        }
    }

    // an `any` as a JsonValue, through its text: for a replacer function, which is asked about each value
    function anyToValue<R = JsonValue>(value: any): R {
        return JsonValue.parseExact(textOf(value, "", true));
    }

    // the keys a replacer array keeps (`JSON.stringify(o, ["a", "c"])`, TypeScriptCompiler#1830); none for null
    function replacerKeys<P>(replacer: P): string[] {
        const keys: string[] = [];
        if (typeof replacer == "array") {
            for (const key of replacer) {
                keys.push(`${key}`);
            }
        }

        return keys;
    }

    // A replacer function's value (TypeScriptCompiler#1976): it is given each value with its key, from the top down, and
    // what it gives is written in its place, its own members given to it in turn. undefined (or a function) leaves an
    // object's member out, and is null in an array, as in JavaScript.
    function replacedValue<R = JsonValue, F = null>(json: R, key: string, replacer: F): R | undefined {
        const given = replacer(key, json.toAny());
        if (given === undefined || typeof given == "function") {
            return undefined;
        }

        const value: JsonValue = anyToValue(given);
        if (value.kind == "array") {
            const list = JsonValue.newArray();
            for (let i = 0; i < value.length; i++) {
                const item = replacedValue(value.at(i), "" + i, replacer);
                list.push(item === undefined ? new JsonValue() : item);
            }

            return list;
        }

        if (value.kind == "object") {
            const members = JsonValue.newObject();
            for (const name of value.keys()) {
                const member = replacedValue(value.get(name), name, replacer);
                if (member !== undefined) {
                    members.set(name, member);
                }
            }

            return members;
        }

        return value;
    }

    // `replacer`: null, an array of the keys to keep, in each object of the value, or a function of each key and value
    // (not under -mm=own, which reads no `any` by key)
    function stringify<T, S = string, P = null>(value: T, replacer?: P, space?: S): string {
        // one call of toValue: under -mm=own a value used on two paths counts as moved on the first
        let spacing = "";
        if (space != undefined) {
            spacing = indent(<S>space);
        }

        let keys: string[] = [];
        let filtered = false;
        if (replacer != undefined) {
            keys = replacerKeys(<P>replacer);
            filtered = typeof replacer == "array";
        }

        // a replacer is asked about the value as a JsonValue, read from its text (with NaN and -0 in it as they are)
        const replaces = filtered || typeof replacer == "function";
        const text = textOf(value, replaces ? "" : spacing, replaces);

        if (filtered) {
            return JsonValue.parseExact(text).kept(keys).stringify(spacing);
        }

        if (__MEMORY_MODEL__ != "own") {
            // (own reads no `any` by key: the compiler says so)
            if (typeof replacer == "function") {
                const replaced = replacedValue(JsonValue.parseExact(text), "", <P>replacer);
                return replaced === undefined ? <string><any>undefined : replaced.stringify(spacing);
            }
        }

        return text;
    }

    // (the writer is used in textBy only: see __JsonText.take)
    function textOf<T>(value: T, space: string, exact: boolean): string {
        const taken = __JsonText.take();
        try {
            return textBy(taken, value, space, exact);
        } finally {
            if (taken) {
                __JsonText.give();
            }
        }
    }

    function textBy<T>(taken: boolean, value: T, space: string, exact: boolean): string {
        const out = __JsonText.of(taken, space, exact);
        writeGiven(out, value);
        return out.text();
    }

    function writeGiven<T, W = __JsonText>(out: W, value: T): void {
        if (__MEMORY_MODEL__ == "own") {
            writeValue(out, value);
        } else {
            if (__fits<string, __KnownType<T>>("")) {
                writeValue(out, value);
            } else {
                out.any(<any>value, false);
            }
        }
    }
}

// JsNode is what a JSON text holds, by its types (lib.d.ts)
namespace JsNode {
    // a SyntaxError for what is not JSON, as JSON.parse
    // (generic, to be made in the program that calls it: here the parser is not declared yet, and the library itself can't
    // have a type that refers to itself through a Record, TypeScriptCompiler#2430; JsNode is in lib.d.ts)
    function parse<P = __JsonParser, N = JsNode>(text: string): N {
        const parser = new P(text + "", false);
        parser.skipSpace();
        const value = parseNode<P, N>(parser);
        parser.finish();
        return value;
    }

    function parseNode<P, N>(parser: P): N {
        const c = parser.peek();
        if (c == 0x7B) {
            const members: Record<string, N> = {};
            if (parser.opens(0x7D)) {
                do {
                    const key = parser.parseKey();
                    members[key] = parseNode<P, N>(parser);
                } while (parser.goesOn(0x7D));
            }

            return members;
        }

        if (c == 0x5B) {
            const elements: N[] = [];
            if (parser.opens(0x5D)) {
                do {
                    parser.skipSpace();
                    elements.push(parseNode<P, N>(parser));
                } while (parser.goesOn(0x5D));
            }

            return elements;
        }

        if (c == 0x22) return parser.parseString();
        if (c == 0x2D || c >= 0x30 && c <= 0x39) return parser.parseNumber();
        if (c == 0x74) {
            parser.expectWord("true");
            return true;
        }

        if (c == 0x66) {
            parser.expectWord("false");
            return false;
        }

        if (c == 0x6E) {
            parser.expectWord("null");
            return null;
        }

        parser.refuse();
        return null;
    }
}

interface PromiseFulfilledResult<T> {
    status: string;
    value: T;
}

// the other two of Promise.allSettled's types, for code that writes them (TypeScriptCompiler#1944). A promise here is
// settled when it is made, and a rejected one has thrown already, so allSettled gives only fulfilled results
interface PromiseRejectedResult {
    status: string;
    reason: any;
}

type PromiseSettledResult<T> = PromiseFulfilledResult<T> | PromiseRejectedResult;

// thrown where a chain of entries is found to go round, which only a change made by another thread
// while this one reads can do
const CHAIN_LOOPS = "Map or Set changed by another thread while in use";

// what an insert does with a key already there: leaves its value, or replaces it
enum InsertionBehavior {
    None,
    OverwriteExisting,
}

namespace HashHelpers {
    function hashCodeGeneral<K>(key: K): int {
        // the parameter's own bytes: a local copy of it would take it under -mm=own
        const size = sizeof<K>();
        const valueRef = Ref(key);

        switch (size) {
            case 4: return Deref(<Reference<i32>>valueRef);
            case 8:
                const valueRef32 = <Reference<i32>>valueRef;
                const hash32 = (Deref(valueRef32[1]) >> 1) ^ Deref(valueRef32[0]);
                return hash32;
        }

        return hashCodeBinary(valueRef, size);
    }

    // The bucket of a hash code among `count`: the code's bits spread by a multiplication, then scaled to the count -
    // two multiplications. A remainder was a division at every lookup, as long as the rest of one with a short key
    // (TypeScriptCompiler#2564). Any count does, and codes that follow one another (whole numbers as keys) fall evenly.
    // (generic, as everything of this file is: the file is compiled into each program too, and a plain function here
    // would be defined twice, in the library and in the program)
    function bucketOf<X = int>(hashCode: int, count: index): index {
        const spread: uint = <uint>hashCode * 2654435769;
        return <index>((<u64>spread * <u64>count) >> 32);
    }

    function hashCode<K>(key: K): int {
        if (typeof (key) == "string") {
            return hashCodeString(<string>key);
        }

        // every NaN is one key, and -0 is 0, as JavaScript's SameValueZero has them (TypeScriptCompiler#1867): a NaN's
        // bits differ with how it was made
        if (typeof (key) == "number") {
            const n = <number>key;
            if (n != n) {
                return 0x7FF80000;
            }

            if (n == 0) {
                return 0;
            }
        }

        // a function given as another function type (`set.add(f)` of an `f` with fewer parameters than the set's functions
        // have) is an adapter, made anew by each conversion, that `==` looks through and an address does not: a listener
        // was never found again. All of them share a bucket, a chain compared from its start
        if (typeof (key) == "function") {
            return 0;
        }

        // a key typed `object` is a box, as `any` is, and each conversion of an instance to `object`
        // makes a new one: hashed by its address, a key was never found again (TypeScriptCompiler#1256).
        // Hashed as an `any` by what the box holds - the instance's pointer - the same instance gives
        // the same hash; `==` compares what the boxes hold too. One call for both: under -mm=own a
        // second call given an `any` key is a second keep of the parameter, which own refuses
        if (__is_any(key) || __is<object, K>(key)) {
            return hashCodeAny(key);
        }

        return hashCodeGeneral(key);
    }
}

namespace EqualityHelper {
    function equals<K>(l: K, r: K): boolean {
        // keys typed `any`: SameValueZero - 0, false, null, "" and undefined are five keys, not one (`==` made them one,
        // TypeScriptCompiler#1896), and a NaN is a NaN, the one value not `===` itself
        if (__is_any(l)) {
            return l === r || (l !== l && r !== r);
        }

        if (typeof (l) == "string") {
            return <string>l == <string>r;
        }

        // NaN is NaN (SameValueZero, TypeScriptCompiler#1867)
        if (typeof (l) == "number") {
            const a = <number>l;
            const b = <number>r;
            return a == b || (a != a && b != b);
        }

        return l == r;
    }
}

/// <summary>
/// next: 0-based index of next entry in chain: -1 means end of chain
/// also encodes whether this entry _itself_ is part of the free list by changing sign and subtracting 3,
/// so -2 means end of free list, -3 means index 0 but on free list, -4 means index 1 but on free list, etc.
/// </summary>
// a tuple, not an object type: the entries are values in the array, written in place through Ref(entries[i])
// (an object type is a reference, TypeScriptCompiler#1205: each entry would be an object of its own, and a slot
// the array grew by would hold none)
// Entries stand in the order they were added (`order` grows along them and is never given twice). A deleted one
// stays where it is, a gap, until the gaps are closed (`next` is DELETED_ENTRY).
type MapEntry<TKey, TValue> = [hashCode: uint, next: int, order: s64, key: TKey, value: TValue];

const DELETED_ENTRY = -2;

// The text of a Map's or a Set's element. A function has none here (a Set of listeners, TypeScriptCompiler#1636), and an
// object of a class without a toString is JavaScript's: `new Set<C>()` did not compile (#1693)
// `value` into `result`, an array's elements `depth` levels down (Array.flat with a depth)
function __flatInto<E>(result: any[], value: E, depth: number): void {
    if (typeof value == "array") {
        if (depth >= 1) {
            for (const v of value) {
                __flatInto(result, v, depth - 1);
            }
        } else {
            result.push(<any>value);
        }
    } else {
        result.push(<any>value);
    }
}

function __elementText<T>(value: T): string {
    if (typeof value == "function") {
        return "[Function]";
    } else if (typeof value == "class") {
        if ("toString" in value) {
            return <string>value;
        } else {
            return "[object Object]";
        }
    } else {
        // (a union with a function, `Fn | [Fn, string]`: by what it holds, TypeScriptCompiler#2283. No else, as in
        // JSON.toValue)
        if (__fits<string, __HoldsFunction<T>>("")) {
            if (__fits<string, __HoldsType<T, string>>("")) {
                if (typeof value == "string") {
                    return <string>value + "";
                }
            }

            if (__fits<string, __HoldsType<T, number>>("")) {
                if (typeof value == "number") {
                    return <number>value + "";
                }
            }

            return "[object Object]";
        }

        if (__fits<number, __HoldsFunction<T>>(0)) {
            return <string>value + "";
        }

        return "";
    }
}

// -mm=own: keys and values are values, strings, `any` or Shared<T> handles; an object goes in as Shared<T>
@sharedElements
class Map<K = any, V = any> {
    // JSON.stringify writes it as {}, as JavaScript does, not by its fields (TypeScriptCompiler#1957)
    _jsonAsEmpty(): boolean {
        return true;
    }


    private buckets: int[];
    private _entries: MapEntry<K, V>[];
    // the slots used, the gaps of deleted entries among them
    private count: int;
    private freeCount: int;
    // no entry is before this slot
    private first: int;
    private lastOrder: s64;
    // times the entries changed their slots, or were all dropped
    private moves: int;
    private version: int;

    constructor(values?: [K, V][]) {
        if (values == undefined) {
            this.initialize(0);
        }
        else {
            this.initialize(values.length);
            // a key given twice keeps its last value, as in JavaScript
            for (const [k, v] of values) this.tryInsert(k, v, InsertionBehavior.OverwriteExisting);
        }
    }

    get size() {
        // the entries deleted are gaps, still counted
        return this.count - this.freeCount;
    }

    // The buckets are emptied where they are and keep their length: every lookup takes a hash
    // modulo that length, and modulo none it is not a number (the index it then makes is whatever
    // the processor gives for one). The next insert finds no room in the entries and resizes both.
    clear() {
        const count = this.count;
        if (count > 0) {
            const buckets = this.buckets;
            for (let i = 0; i < buckets.length; i++) buckets[i] = 0;

            this.count = 0;
            this.freeCount = 0;
            this.first = 0;
            this.moves++;
            this._entries.length = 0;
        }
    }

    set(k: K, v: V) {
        this.tryInsert(k, v, InsertionBehavior.OverwriteExisting);
        return this;
    }

    get(k: K): V | undefined {
        return this.findValue(k);
    }

    has(k: K): boolean {
        return this.hasValue(k);
    }

    delete(k: K): boolean {
        return this.removeValue(k);
    }

    @borrows("this")
    entries() {
        return this.iter();
    }

    @borrows("this")
    keys() {
        return this.iterKey();
    }

    @borrows("this")
    values() {
        return this.iterValue();
    }

    forEach(f: (value: V, key: K, map: Map<K, V>) => void) {
        let moves = this.moves;
        for (let i = this.first; i < this.count;) {
            const order = this._entries[i].order;
            if (this._entries[i].next >= -1) {
                f(this._entries[i].value, this._entries[i].key, this);
            }

            if (moves == this.moves) {
                i++;
            }
            else {
                i = this.slotAfter(order);
                moves = this.moves;
            }
        }
    }

    @borrows("this")
    [Symbol.iterator]() {
        return this.entries();
    }

    // (TypeScriptCompiler#1685)
    toString() {
        let result = "";
        for (let i = this.first; i < this.count; i++) {
            if (this._entries[i].next < -1) continue;
            if (result.length > 0) result += ", ";
            result += __elementText(this._entries[i].key) + " => " + __elementText(this._entries[i].value);
        }

        return `Map(${this.size}) { ${result} }`;
    }

    private initialize(capacity: int) {
        const size = PrimeHelpers.getPrime(capacity);
        let buckets: int[] = [];
        buckets.length = size;
        let entries: MapEntry<K, V>[] = [];
        entries.length = size;

        this.buckets = buckets;
        this._entries = entries;

        return size;
    }

    // unsigned: a negative hash code (a negative int key, or a number or a handle with its top
    // bit set) gave a negative index, in front of the buckets
    private getBucket(hashCode: int): int {
        const buckets = this.buckets;
        return buckets[HashHelpers.bucketOf(hashCode, buckets.length)];
    }

    private setBucket(hashCode: int, value: int) {
        const buckets = this.buckets;
        buckets[HashHelpers.bucketOf(hashCode, buckets.length)] = value;
    }

    private newHashCodes(entries: MapEntry<K, V>[]) {
        const count = entries.length;
        for (let i = 0; i < count; i++) {
            if (entries[i].next >= -1) {
                entries[i].hashCode = <uint>HashHelpers.hashCode(entries[i].key);
            }
        }
    }

    private resizeHelper(newSize: int, forceNewHashCodes: boolean) {
        const count = this.count;
        // the entries array grows where it is: its entries stay its own (under -mm=own nothing can
        // move them out of it into another array)
        this._entries.length = newSize;

        if (forceNewHashCodes) {
            this.newHashCodes(this._entries);
        }

        this.buckets = [];
        this.buckets.length = newSize;
        for (let i = 0; i < count; i++) {
            if (this._entries[i].next >= -1) {
                const hashCode = this._entries[i].hashCode;
                this._entries[i].next = this.getBucket(hashCode) - 1; // Value in _buckets is 1-based
                this.setBucket(hashCode, i + 1);
            }
        }
    }

    // room for one more entry at the end: the gaps closed when there are many, else a longer array
    private resize() {
        if (this.freeCount > 0 && this.freeCount >= this.count / 4) {
            this.closeGaps();
        }
        else {
            this.resizeHelper(PrimeHelpers.expandPrime(this.count), false);
        }
    }

    // by exchanges, which move nothing out of the array (-mm=own); the deleted entries end up last and are dropped
    private closeGaps() {
        const size = this._entries.length;
        const count = this.count;
        let to = 0;
        for (let i = 0; i < count; i++) {
            if (this._entries[i].next >= -1) {
                if (i != to) {
                    [this._entries[to], this._entries[i]] = [this._entries[i], this._entries[to]];
                }

                to++;
            }
        }

        this._entries.length = to;
        this.count = to;
        this.freeCount = 0;
        this.first = 0;
        this.moves++;
        this.resizeHelper(size, false);
    }

    // The slot after the entry numbered `order`: an iteration asks it when what ran since its last step closed the
    // gaps, or cleared all.
    private slotAfter(order: s64): int {
        let from = 0;
        let to = this.count;
        while (from < to) {
            const middle = (from + to) >> 1;
            if (this._entries[middle].order > order) to = middle; else from = middle + 1;
        }

        return from;
    }

    private tryInsert(key: K, value: V, behavior: InsertionBehavior): boolean {
        const hashCode = <uint>HashHelpers.hashCode(key);

        let collisionCount: uint = 0;
        let bucket = this.getBucket(hashCode);
        let i = bucket - 1; // Value in _buckets is 1-based

        let found = -1;
        while (<uint>i < <uint>this._entries.length) {
            if (this._entries[i].hashCode == hashCode && EqualityHelper.equals(this._entries[i].key, key)) {
                found = i;
                break;
            }

            i = this._entries[i].next;
            collisionCount++;
            if (collisionCount > <uint>this._entries.length) {
                // the chain goes round: another thread changed it under this one. The loop
                // would never end
                throw new Error(CHAIN_LOOPS);
            }
        }

        if (found >= 0 && behavior != InsertionBehavior.OverwriteExisting) {
            return false;
        }

        // The key and the value go into the entry in one place, outside the loop: under -mm=own the
        // path that does not take them releases them. An entry overwritten keeps its place in its
        // chain.
        let index = found;
        let next = 0;
        let order: s64 = 0;
        if (found >= 0) {
            next = this._entries[found].next;
            order = this._entries[found].order;
        }
        else {
            // always at the end, never in a deleted one's slot: entries are iterated in the order they were added
            // (TypeScriptCompiler#1679)
            if (this.count == this._entries.length) {
                this.resize();
                bucket = this.getBucket(hashCode);
            }

            index = this.count;
            this.count++;
            order = ++this.lastOrder;
            next = bucket - 1; // Value in _buckets is 1-based
        }

        // a tuple of the entry's fields, in their order: under -mm=own an object literal that holds
        // what it owns moves only into a local, a tuple anywhere
        this._entries[index] = <MapEntry<K, V>>[hashCode, next, order, key, value];

        if (found < 0) {
            this.setBucket(hashCode, index + 1); // Value in _buckets is 1-based
        }

        this.version++;

        // Value types never rehash
        if (collisionCount > PrimeHelpers.hashCollisionThreshold) {
            this.newHashCodes(this._entries);
        }

        return true;
    }

    private findValue(key: K): V | undefined {
        const hashCode = <uint>HashHelpers.hashCode(key);
        let i = this.getBucket(hashCode);
        let entries = this._entries;
        let collisionCount: uint = 0;

        i--; // Value in _buckets is 1-based; subtract 1 from i. We do it here so it fuses with the following conditional.
        do {
            if (<uint>i >= <uint>entries.length) {
                // not found
                return undefined;
            }

            const entry = Ref(entries[i]);
            if (entry.hashCode == hashCode && EqualityHelper.equals(entry.key, key)) {
                // found
                return entry.value;
            }

            i = entry.next;

            collisionCount++;
        } while (collisionCount <= <uint>entries.length);

        // The chain of entries forms a loop; which means a concurrent update has happened.
        // Break out of the loop and throw, rather than looping forever.
        throw new Error(CHAIN_LOOPS);
    }

    private hasValue(key: K): boolean {
        const hashCode = <uint>HashHelpers.hashCode(key);
        let i = this.getBucket(hashCode);
        let entries = this._entries;
        let collisionCount: uint = 0;

        i--; // Value in _buckets is 1-based; subtract 1 from i. We do it here so it fuses with the following conditional.
        do {
            if (<uint>i >= <uint>entries.length) {
                // not found
                return false;
            }

            const entry = Ref(entries[i]);
            if (entry.hashCode == hashCode && EqualityHelper.equals(entry.key, key)) {
                // found
                return true;
            }

            i = entry.next;

            collisionCount++;
        } while (collisionCount <= <uint>entries.length);

        // The chain of entries forms a loop; which means a concurrent update has happened.
        // Break out of the loop and throw, rather than looping forever.
        throw new Error(CHAIN_LOOPS);
    }

    private removeValue(key: K): boolean {
        const hashCode = <uint>HashHelpers.hashCode(key);
        let bucket = this.getBucket(hashCode);
        let entries = this._entries;
        let collisionCount: uint = 0;

        let last = -1;
        let i = bucket - 1; // Value in buckets is 1-based
        while (i >= 0) {
            const entry = Ref(entries[i]);
            if (entry.hashCode == hashCode && EqualityHelper.equals(entry.key, key)) {
                if (last < 0) {
                    bucket = entry.next + 1; // Value in buckets is 1-based
                    this.setBucket(hashCode, bucket);
                }
                else {
                    entries[last].next = entry.next;
                }

                entry.next = DELETED_ENTRY;
                this.dropEntry(i);
                return true;
            }

            last = i;
            i = entry.next;

            collisionCount++;
            if (collisionCount > <uint>entries.length) {
                // The chain of entries forms a loop; which means a concurrent update has happened.
                // Break out of the loop and throw, rather than looping forever.
                throw new Error(CHAIN_LOOPS);
            }
        }

        return false;
    }

    // The entry of a deleted key, off its chain, is a gap: it lets go of the key and the value (they were kept until the
    // table was made again, #231), and keeps its number, which an iteration at it asks for. Its slot changes places
    // with the last of the array, which is not used - one more where it is - and that one is cut off.
    // Not under -mm=own: what a loop reads of an entry it only borrows, and the loop may have deleted it.
    private dropEntry(i: int) {
        this.freeCount++;
        if (__MEMORY_MODEL__ != "own") {
            const size = this._entries.length;
            const last = this.count < size ? size - 1 : size;
            const order = this._entries[i].order;
            this._entries.length = last + 1;
            [this._entries[i], this._entries[last]] = [this._entries[last], this._entries[i]];
            this._entries.length = last;
            this._entries.length = size;
            this._entries[i].next = DELETED_ENTRY;
            this._entries[i].order = order;
        }

        if (this.freeCount == this.count) {
            // none is left, so no chain either: the next one goes in the first slot
            this.count = 0;
            this.freeCount = 0;
            this.first = 0;
            this.moves++;
            return;
        }

        while (this.first < this.count && this._entries[this.first].next < -1) {
            this.first++;
        }
    }

    // The entries are read through `this` at each step, not kept in the state: under -mm=own the
    // state borrows the map itself, and may not keep a field read out of it.
    @borrows("this")
    private *iter() {
        let moves = this.moves;
        for (let i = this.first; i < this.count;) {
            const order = this._entries[i].order;
            if (this._entries[i].next >= -1) {
                const key = this._entries[i].key;
                const value = this._entries[i].value;
                // `[key, value]`, as in JavaScript: a tuple without labels, which JSON.stringify writes as an array
                // (a labelled one was `{"key": ..., "value": ...}`)
                yield <[K, V]>[key, value];
            }

            if (moves == this.moves) {
                i++;
            }
            else {
                i = this.slotAfter(order);
                moves = this.moves;
            }
        }
    }

    @borrows("this")
    private *iterKey() {
        let moves = this.moves;
        for (let i = this.first; i < this.count;) {
            const order = this._entries[i].order;
            if (this._entries[i].next >= -1) {
                const key = this._entries[i].key;
                yield key;
            }

            if (moves == this.moves) {
                i++;
            }
            else {
                i = this.slotAfter(order);
                moves = this.moves;
            }
        }
    }

    @borrows("this")
    private *iterValue() {
        let moves = this.moves;
        for (let i = this.first; i < this.count;) {
            const order = this._entries[i].order;
            if (this._entries[i].next >= -1) {
                const value = this._entries[i].value;
                yield value;
            }

            if (moves == this.moves) {
                i++;
            }
            else {
                i = this.slotAfter(order);
                moves = this.moves;
            }
        }
    }
}


static class Map {
    // The items in groups, by the key `keySelector` gives each: the groups in the order their keys
    // first come, the items in each in their own order. An item goes to its group by the group's number, which a map
    // of the keys gives: a pass over the items for each group took a time that grew with items by groups, and lost
    // the items of a key that equals no key, NaN (#232).
    // Not under -mm=own, where a Map's values are values, strings, `any` or Shared<T>, not arrays.
    public groupBy<K, T>(items: T[], keySelector: (item: T, index: number) => K): Map<K, T[]> {
        const keys: K[] = [];
        const lists: T[][] = [];
        const numbers = new Map<K, int>();
        for (let i = 0; i < items.length; i++) {
            const key = keySelector(items[i], i);
            const number = numbers.get(key);
            if (number === undefined) {
                numbers.set(key, lists.length);
                keys.push(key);
                lists.push([items[i]]);
            } else {
                lists[number].push(items[i]);
            }
        }

        const groups = new Map<K, T[]>();
        for (let i = 0; i < keys.length; i++) {
            groups.set(keys[i], lists[i]);
        }

        return groups;
    }
}

/// <summary>
/// next: 0-based index of next entry in chain: -1 means end of chain
/// also encodes whether this entry _itself_ is part of the free list by changing sign and subtracting 3,
/// so -2 means end of free list, -3 means index 0 but on free list, -4 means index 1 but on free list, etc.
/// </summary>
// a tuple, not an object type: the entries are values in the array, written in place through Ref(entries[i])
// (an object type is a reference, TypeScriptCompiler#1205: each entry would be an object of its own, and a slot
// the array grew by would hold none)
// (in the order they were added, as a Map's)
type SetEntry<TValue> = [hashCode: uint, next: int, order: s64, value: TValue];

// -mm=own: elements are values, strings, `any` or Shared<T> handles; an object goes in as Shared<T>
@sharedElements
class Set<V = any> {
    // JSON.stringify writes it as {}, as JavaScript does, not by its fields (TypeScriptCompiler#1957)
    _jsonAsEmpty(): boolean {
        return true;
    }


    private buckets: int[];
    private _entries: SetEntry<V>[];
    // the slots used, the gaps of deleted entries among them
    private count: int;
    private freeCount: int;
    // no entry is before this slot
    private first: int;
    private lastOrder: s64;
    // times the entries changed their slots, or were all dropped
    private moves: int;
    private version: int;

    constructor(values?: V[]) {
        if (values == undefined) {
            this.initialize(0);
        }
        else {
            this.initialize(values.length);
            for (const v of values) this.AddIfNotPresent(v, InsertionBehavior.None);
        }
    }

    get size() {
        // the entries deleted are gaps, still counted
        return this.count - this.freeCount;
    }

    // The buckets are emptied where they are and keep their length: every lookup takes a hash
    // modulo that length, and modulo none it is not a number (the index it then makes is whatever
    // the processor gives for one). The next insert finds no room in the entries and resizes both.
    clear() {
        const count = this.count;
        if (count > 0) {
            const buckets = this.buckets;
            for (let i = 0; i < buckets.length; i++) buckets[i] = 0;

            this.count = 0;
            this.freeCount = 0;
            this.first = 0;
            this.moves++;
            this._entries.length = 0;
        }
    }

    add(v: V) {
        this.AddIfNotPresent(v, InsertionBehavior.None);
        return this;
    }

    has(v: V): boolean {
        return this.hasValue(v);
    }

    delete(v: V): boolean {
        return this.removeValue(v);
    }

    // `[value, value]` for each value, as in JavaScript (a set's key is its value): it gave the values alone
    @borrows("this")
    entries() {
        return this.iterEntries();
    }

    @borrows("this")
    keys() {
        return this.iter();
    }

    @borrows("this")
    values() {
        return this.iter();
    }

    // the value twice, as JavaScript gives it: a Map's callback takes (value, key, map)
    forEach(f: (value: V, value2: V, set: Set<V>) => void) {
        let moves = this.moves;
        for (let i = this.first; i < this.count;) {
            const order = this._entries[i].order;
            if (this._entries[i].next >= -1) {
                f(this._entries[i].value, this._entries[i].value, this);
            }

            if (moves == this.moves) {
                i++;
            }
            else {
                i = this.slotAfter(order);
                moves = this.moves;
            }
        }
    }

    @borrows("this")
    [Symbol.iterator]() {
        return this.iter();
    }

    // (each value's text: a Set has no join, and this did not compile when it was made, TypeScriptCompiler#1828)
    toString() {
        let result = "";
        for (const value of this.iter()) {
            if (result.length > 0) result += ", ";
            result += __elementText(value);
        }

        return `Set(${this.size}) { ${result} }`;
    }

    // The other set is any set-like object - a Set, or one of any class with `size`, `has` and `keys` - as in
    // JavaScript: each method is made for the argument's own class. Given a set-like class as a Set, a call ran the
    // Set's methods on it and crashed (TypeScriptCompiler#1916).
    difference<S = Set<V>>(other: S): Set<V> {
        const result = new Set<V>();
        for (const value of this.iter()) {
            if (other.has(value)) continue;
            result.add(value);
        }

        return result;
    }

    intersection<S = Set<V>>(other: S): Set<V> {
        const result = new Set<V>();
        for (const value of this.iter())
            if (other.has(value)) result.add(value);
        return result;
    }

    union<S = Set<V>>(other: S): Set<V> {
        const result = new Set<V>();
        for (const value of this.iter())
            result.add(value);
        for (const value of other.keys())
            result.add(value);
        return result;
    }

    symmetricDifference<S = Set<V>>(other: S): Set<V> {
        const result = new Set<V>();
        for (const value of this.iter()) {
            if (other.has(value)) continue;
            result.add(value);
        }

        for (const value of other.keys()) {
            if (this.has(value)) continue;
            result.add(value);
        }

        return result;
    }

    isDisjointFrom<S = Set<V>>(other: S): boolean {
        for (const value of this.iter()) {
            if (other.has(value)) return false;
        }

        return true;
    }

    // a set larger than the other is no subset of it, whatever the other's has() says (as JavaScript's)
    isSubsetOf<S = Set<V>>(other: S): boolean {
        if (this.size > other.size) return false;
        for (const value of this.iter()) {
            if (!other.has(value)) return false;
        }

        return true;
    }

    isSupersetOf<S = Set<V>>(other: S): boolean {
        if (this.size < other.size) return false;
        for (const value of other.keys()) {
            if (!this.has(value)) return false;
        }

        return true;
    }

    private join(): string {
        let result = "";
        let first = true;
        for (const value of this.iter()) {
            if (!first) result += ", ";
            result += __elementText(value);
            first = false;
        }

        return result;
    }

    private initialize(capacity: int) {
        const size = PrimeHelpers.getPrime(capacity);
        let buckets: int[] = [];
        buckets.length = size;
        let entries: SetEntry<V>[] = [];
        entries.length = size;

        this.buckets = buckets;
        this._entries = entries;

        return size;
    }

    // unsigned: a negative hash code (a negative int key, or a number or a handle with its top
    // bit set) gave a negative index, in front of the buckets
    private getBucket(hashCode: int): int {
        const buckets = this.buckets;
        return buckets[HashHelpers.bucketOf(hashCode, buckets.length)];
    }

    private setBucket(hashCode: int, value: int) {
        const buckets = this.buckets;
        buckets[HashHelpers.bucketOf(hashCode, buckets.length)] = value;
    }

    private newHashCodes(entries: SetEntry<V>[]) {
        const count = entries.length;
        for (let i = 0; i < count; i++) {
            if (entries[i].next >= -1) {
                entries[i].hashCode = <uint>HashHelpers.hashCode(entries[i].value);
            }
        }
    }

    private resizeHelper(newSize: int, forceNewHashCodes: boolean) {
        const count = this.count;
        // the entries array grows where it is: its entries stay its own (under -mm=own nothing can
        // move them out of it into another array)
        this._entries.length = newSize;

        if (forceNewHashCodes) {
            this.newHashCodes(this._entries);
        }

        this.buckets = [];
        this.buckets.length = newSize;
        for (let i = 0; i < count; i++) {
            if (this._entries[i].next >= -1) {
                const hashCode = this._entries[i].hashCode;
                this._entries[i].next = this.getBucket(hashCode) - 1; // Value in _buckets is 1-based
                this.setBucket(hashCode, i + 1);
            }
        }
    }

    // room for one more entry at the end: the gaps closed when there are many, else a longer array
    private resize() {
        if (this.freeCount > 0 && this.freeCount >= this.count / 4) {
            this.closeGaps();
        }
        else {
            this.resizeHelper(PrimeHelpers.expandPrime(this.count), false);
        }
    }

    // by exchanges, which move nothing out of the array (-mm=own); the deleted entries end up last and are dropped
    private closeGaps() {
        const size = this._entries.length;
        const count = this.count;
        let to = 0;
        for (let i = 0; i < count; i++) {
            if (this._entries[i].next >= -1) {
                if (i != to) {
                    [this._entries[to], this._entries[i]] = [this._entries[i], this._entries[to]];
                }

                to++;
            }
        }

        this._entries.length = to;
        this.count = to;
        this.freeCount = 0;
        this.first = 0;
        this.moves++;
        this.resizeHelper(size, false);
    }

    // The slot after the entry numbered `order`: an iteration asks it when what ran since its last step closed the
    // gaps, or cleared all.
    private slotAfter(order: s64): int {
        let from = 0;
        let to = this.count;
        while (from < to) {
            const middle = (from + to) >> 1;
            if (this._entries[middle].order > order) to = middle; else from = middle + 1;
        }

        return from;
    }

    private AddIfNotPresent(value: V, behavior: InsertionBehavior): boolean {
        const hashCode = <uint>HashHelpers.hashCode(value);

        let collisionCount: uint = 0;
        let bucket = this.getBucket(hashCode);
        let i = bucket - 1; // Value in _buckets is 1-based

        let found = false;
        while (<uint>i < <uint>this._entries.length) {
            if (this._entries[i].hashCode == hashCode && EqualityHelper.equals(this._entries[i].value, value)) {
                found = true;
                break;
            }

            i = this._entries[i].next;
            collisionCount++;
            if (collisionCount > <uint>this._entries.length) {
                // the chain goes round: another thread changed it under this one. The loop
                // would never end
                throw new Error(CHAIN_LOOPS);
            }
        }

        // outside the loop: under -mm=own the path that does not take the value releases it
        if (found) {
            // a value equal to one in the set is not put in again, whatever the behavior
            return false;
        }

        // at the end, as a Map's entry
        if (this.count == this._entries.length) {
            this.resize();
            bucket = this.getBucket(hashCode);
        }

        const index = this.count;
        this.count++;
        const order = ++this.lastOrder;

        // a tuple of the entry's fields, in their order: under -mm=own an object literal that holds
        // what it owns moves only into a local, a tuple anywhere
        this._entries[index] = <SetEntry<V>>[hashCode, bucket - 1 /* Value in _buckets is 1-based */, order, value];

        this.setBucket(hashCode, index + 1); // Value in _buckets is 1-based
        this.version++;

        // Value types never rehash
        if (collisionCount > PrimeHelpers.hashCollisionThreshold) {
            this.newHashCodes(this._entries);
        }

        return true;
    }

    private hasValue(value: V): boolean {
        const hashCode = <uint>HashHelpers.hashCode(value);
        let i = this.getBucket(hashCode);
        let entries = this._entries;
        let collisionCount: uint = 0;

        i--; // Value in _buckets is 1-based; subtract 1 from i. We do it here so it fuses with the following conditional.
        do {
            if (<uint>i >= <uint>entries.length) {
                // not found
                return false;
            }

            const entry = Ref(entries[i]);
            if (entry.hashCode == hashCode && EqualityHelper.equals(entry.value, value)) {
                // found
                return true;
            }

            i = entry.next;

            collisionCount++;
        } while (collisionCount <= <uint>entries.length);

        // The chain of entries forms a loop; which means a concurrent update has happened.
        // Break out of the loop and throw, rather than looping forever.
        throw new Error(CHAIN_LOOPS);
    }

    private removeValue(value: V): boolean {
        const hashCode = <uint>HashHelpers.hashCode(value);
        let bucket = this.getBucket(hashCode);
        let entries = this._entries;
        let collisionCount: uint = 0;

        let last = -1;
        let i = bucket - 1; // Value in buckets is 1-based
        while (i >= 0) {
            const entry = Ref(entries[i]);
            if (entry.hashCode == hashCode && EqualityHelper.equals(entry.value, value)) {
                if (last < 0) {
                    bucket = entry.next + 1; // Value in buckets is 1-based
                    this.setBucket(hashCode, bucket);
                }
                else {
                    entries[last].next = entry.next;
                }

                entry.next = DELETED_ENTRY;
                this.dropEntry(i);
                return true;
            }

            last = i;
            i = entry.next;

            collisionCount++;
            if (collisionCount > <uint>entries.length) {
                // The chain of entries forms a loop; which means a concurrent update has happened.
                // Break out of the loop and throw, rather than looping forever.
                throw new Error(CHAIN_LOOPS);
            }
        }

        return false;
    }

    // The entry of a deleted value, off its chain, is a gap: it lets go of it (they were kept until the
    // table was made again, #231), and keeps its number, which an iteration at it asks for. Its slot changes places
    // with the last of the array, which is not used - one more where it is - and that one is cut off.
    // Not under -mm=own: what a loop reads of an entry it only borrows, and the loop may have deleted it.
    private dropEntry(i: int) {
        this.freeCount++;
        if (__MEMORY_MODEL__ != "own") {
            const size = this._entries.length;
            const last = this.count < size ? size - 1 : size;
            const order = this._entries[i].order;
            this._entries.length = last + 1;
            [this._entries[i], this._entries[last]] = [this._entries[last], this._entries[i]];
            this._entries.length = last;
            this._entries.length = size;
            this._entries[i].next = DELETED_ENTRY;
            this._entries[i].order = order;
        }

        if (this.freeCount == this.count) {
            // none is left, so no chain either: the next one goes in the first slot
            this.count = 0;
            this.freeCount = 0;
            this.first = 0;
            this.moves++;
            return;
        }

        while (this.first < this.count && this._entries[this.first].next < -1) {
            this.first++;
        }
    }

    // The entries are read through `this` at each step, not kept in the state: under -mm=own the
    // state borrows the set itself, and may not keep a field read out of it.
    @borrows("this")
    private *iter() {
        let moves = this.moves;
        for (let i = this.first; i < this.count;) {
            const order = this._entries[i].order;
            if (this._entries[i].next >= -1) {
                const value = this._entries[i].value;
                yield value;
            }

            if (moves == this.moves) {
                i++;
            }
            else {
                i = this.slotAfter(order);
                moves = this.moves;
            }
        }
    }

    @borrows("this")
    private *iterEntries() {
        let moves = this.moves;
        for (let i = this.first; i < this.count;) {
            const order = this._entries[i].order;
            if (this._entries[i].next >= -1) {
                // (two reads of the field, as Map's two: one value put into the tuple twice crashed under -mm=own)
                const key = this._entries[i].value;
                const value = this._entries[i].value;
                yield <[V, V]>[key, value];
            }

            if (moves == this.moves) {
                i++;
            }
            else {
                i = this.slotAfter(order);
                moves = this.moves;
            }
        }
    }
}

// The value of a string index signature, `{ [key: string]: T }`, and of an object literal with a key known
// only at run time (`{ [m]: v }`): its entries, by key, in the order they were added. The compiler reads
// `d[k]`, `d["name"]` and `d.name` as `get` (T | undefined: undefined for a key it does not hold) and
// writes them with `set`; outside this class they are always entries, never these members (@dictionary).
// Under -mm=own it owns its values: a value written in moves in, one read borrows, one overwritten or
// deleted is dropped. The keys are its own copies.
// It is the one object that gains and loses keys, so the one Object.preventExtensions, Object.seal and
// Object.freeze close (the compiler calls `close`; `closed` answers Object.isExtensible, isSealed and
// isFrozen): then a write it no longer takes throws a TypeError, as JavaScript's strict mode does.
@dictionary
class ObjectDictionary<T = any> {
    // where each key is among the keys, once there are more than a few of them: the key of a small object is found by
    // looking through its keys, and no map is made for it - each object JSON.parse read had a map of its own, made
    // and filled for its four keys (TypeScriptCompiler#2593)
    private index: Map<string, int> | null;
    // With the map, a key deleted leaves a gap - a slot the map gives for no key - and an array index is added at the
    // end: `settle` closes the gaps and puts the keys in their order when they are asked for. Taken out and put in
    // where they belong each time, with all the slots after them numbered again, n keys took a time that grew with
    // n * n (#230)
    private _keys: string[];
    private _values: T[];
    private _gaps: int;
    // the keys that are there are in their order: the array indexes first, ascending
    private _ordered: boolean;
    // the greatest array index there may be, and whether there may be another key: what an array index added at the
    // end is in order after
    private _greatest: number;
    private _named: boolean;
    // how far it is closed: 0 open, 1 no key added (preventExtensions), 2 nor deleted (seal), 3 nor any
    // value written (freeze)
    private _closed: int;
    // where the key after the one found last is: `for (const k in d) d[k]` asks for them in their order
    private _next: int;

    constructor() {
        this._next = 0;
        this.index = null;
        this._keys = [];
        this._values = [];
        this._gaps = 0;
        this._ordered = true;
        this._greatest = -1;
        this._named = false;
        this._closed = 0;
    }

    // closes it as far as `level` (closed no less than it was: a frozen dictionary stays frozen)
    close(level: int) {
        if (level > this._closed) {
            this._closed = level;
        }
    }

    // how far it is closed, as JavaScript reports it: one that takes no key and has none is sealed and
    // frozen too
    closed(): int {
        return this._closed > 0 && this.size == 0 ? 3 : this._closed;
    }

    get size() {
        return this._keys.length - this._gaps;
    }

    // where the key is among the keys, -1 when it is not one of them
    private find(key: string): int {
        // (not among gaps, which have a text of their own)
        const count: int = this._keys.length;
        const next = this._next;
        if (next < count && this._gaps == 0 && this._keys[next] == key) {
            this._next = next + 1;
            return next;
        }

        if (this.index !== null) {
            const i = this.index!.get(key);
            if (i === undefined) {
                return -1;
            }

            // (written where a walk starts only: many threads may read one dictionary)
            if (i == 0) {
                this._next = 1;
            }

            return i;
        }

        for (let i: int = 0; i < count; i++) {
            if (this._keys[i] == key) {
                if (i == 0) {
                    this._next = 1;
                }

                return i;
            }
        }

        return -1;
    }

    // the keys from `from` on are where they are now: one was added, put in or taken out there. The map of them is
    // made when there are more than are looked through one by one
    private placed(from: int) {
        const count: int = this._keys.length;
        if (this.index === null) {
            if (count <= 8) {
                return;
            }

            this.index = new Map<string, int>();
            from = 0;
        }

        for (let j: int = from; j < count; j++) {
            // (a copy of the key: the keys' own stays theirs)
            this.index!.set("" + this._keys[j], j);
        }
    }

    get(key: string): T | undefined {
        const i = this.find(key);
        if (i < 0) {
            return undefined;
        }

        return this._values[i];
    }

    // writing undefined deletes the entry, unless T has undefined in it: then it is a value as any other
    // (TypeScriptCompiler#2276)
    set(key: string, value: T | undefined) {
        if (value === undefined) {
            if (__fits<string, __TakesUndefined<T>>("")) {
                this.setUndefined(key);
            }

            if (__fits<number, __TakesUndefined<T>>(0)) {
                this.delete(key);
            }

            return;
        }

        const i = this.find(key);
        if (i >= 0 && this._closed == 3) {
            throw new TypeError("Cannot assign to read only property '" + key + "' of object");
        }

        // (given away once: under -mm=own a value that may be undefined could not be moved at each of three places)
        this.place(i < 0 ? this.addKey(key) : i, i < 0, value);
    }

    // a value where its key is: a new one put in, or in place of the one there
    private place(at: number, added: boolean, value: T) {
        if (!added) {
            this._values[at] = value;
        } else if (at < this._values.length) {
            this._values.splice(at, 0, value);
        } else {
            this._values.push(value);
        }
    }

    private setUndefined(key: string) {
        const i = this.find(key);
        if (i < 0) {
            const at = this.addKey(key);
            if (at < this._values.length) {
                this._values.splice(at, 0, <T>undefined);
                return;
            }

            this._values.push(<T>undefined);
            return;
        }

        if (this._closed == 3) {
            throw new TypeError("Cannot assign to read only property '" + key + "' of object");
        }

        this._values[i] = <T>undefined;
    }

    // adds a key that is not there yet; where its value goes among the values
    private addKey(key: string): number {
        if (this._closed > 0) {
            throw new TypeError("Cannot add property " + key + ", object is not extensible");
        }

        // an array index ("0", "85") goes among the others, in ascending order, before every other key, as in
        // JavaScript: `Object.fromEntries([[90, "a"], [85, "b"]])` is {"85":"b","90":"a"} (TypeScriptCompiler#1806)
        const n = this.arrayIndexOf(key);
        if (n < 0) {
            this._named = true;
        } else if (!this._named && n > this._greatest) {
            this._greatest = n;
        } else if (this.index !== null) {
            this._ordered = false;
        } else {
            let at = 0;
            while (at < this._keys.length) {
                const m = this.arrayIndexOf(this._keys[at]);
                if (m < 0 || m > n) {
                    break;
                }

                at++;
            }

            if (n > this._greatest) {
                this._greatest = n;
            }

            if (at < this._keys.length) {
                this._keys.splice(at, 0, "" + key);
                this.placed(at);
                return at;
            }
        }

        // a copy of the key: the caller's stays the caller's
        const last = this._keys.length;
        this._keys.push("" + key);
        this.placed(last);
        return last;
    }

    [key: string]: T | undefined;

    // the key as an array index, the number it is written as with no other text ("7", not "07" nor "7.0"), up to
    // 2^32 - 2; -1 for any other key
    private arrayIndexOf(key: string): number {
        const length = key.length;
        if (length == 0 || length > 10 || (length > 1 && key.charCodeAt(0) == 48 /* 0 */)) {
            return -1;
        }

        let n: number = 0;
        for (let i = 0; i < length; i++) {
            const c = key.charCodeAt(i);
            if (c < 48 || c > 57) {
                return -1;
            }

            n = n * 10 + (c - 48);
        }

        return n <= 4294967294 ? n : -1;
    }

    has(key: string): boolean {
        return this.find(key) >= 0;
    }

    delete(key: string): boolean {
        const i = this.find(key);
        if (i < 0) {
            return false;
        }

        if (this._closed >= 2) {
            throw new TypeError("Cannot delete property '" + key + "' of object");
        }

        if (this.index === null) {
            this._keys.splice(i, 1);
            this._values.splice(i, 1);
            return true;
        }

        // (the value is let go: its slot changes places with one more at the end, which is cut off. The key given may be
        // the one the slot holds)
        this.index!.delete(key);
        const last = this._keys.length - 1;
        if (i < last) {
            this._values.length = last + 2;
            [this._values[i], this._values[last + 1]] = [this._values[last + 1], this._values[i]];
            this._values.length = last + 1;
            this._keys[i] = "";
            this._gaps++;
            if (this._gaps > 32 && this._gaps > this._keys.length / 2) {
                this.settle();
            }
        } else {
            this._values.length = last;
            this._keys.length = last;
        }

        return true;
    }

    // the slots of the keys in the order they are to be: the array indexes ascending, then the others as they were added
    private ordered(): int[] {
        const count: int = this._keys.length;
        const slots: int[] = [];
        const numbers: number[] = [];
        for (let i: int = 0; i < count; i++) {
            const n = this.arrayIndexOf(this._keys[i]);
            numbers.push(n);
            if (n >= 0 && this.index!.get(this._keys[i]) === i) {
                slots.push(i);
            }
        }

        if (!this._ordered) {
            __sortSlots(slots, numbers);
        }

        for (let i: int = 0; i < count; i++) {
            if (numbers[i] < 0 && this.index!.get(this._keys[i]) === i) {
                slots.push(i);
            }
        }

        return slots;
    }

    // the gaps closed, and the keys in their order. By exchanges, which move nothing out of the arrays (-mm=own)
    private settle() {
        if (this._gaps == 0 && this._ordered) {
            return;
        }

        const count: int = this._keys.length;
        const slots = this.ordered();
        const left: int = slots.length;
        this._greatest = -1;
        this._named = false;
        for (let i: int = 0; i < left && !this._named; i++) {
            const n = this.arrayIndexOf(this._keys[slots[i]]);
            if (n >= 0) {
                this._greatest = n;
            } else {
                this._named = true;
            }
        }

        // which slot holds what was at each, and the other way round
        const where: int[] = [];
        const what: int[] = [];
        for (let i: int = 0; i < count; i++) {
            where.push(i);
            what.push(i);
        }

        for (let to: int = 0; to < left; to++) {
            const from = where[slots[to]];
            if (from != to) {
                [this._keys[to], this._keys[from]] = [this._keys[from], this._keys[to]];
                [this._values[to], this._values[from]] = [this._values[from], this._values[to]];
                const moved = what[to];
                what[from] = moved;
                where[moved] = from;
            }

            // (one an exchange for another put here too)
            if (slots[to] != to) {
                this.index!.set("" + this._keys[to], to);
            }
        }

        this._keys.length = left;
        this._values.length = left;
        this._gaps = 0;
        this._ordered = true;
    }

    keys(): string[] {
        if (__MEMORY_MODEL__ != "own") {
            this.settle();
        } else if (this._gaps > 0 || !this._ordered) {
            // (under -mm=own nothing is moved: a loop over the keys of one inside another borrows its values)
            const keys: string[] = [];
            for (const slot of this.ordered()) {
                keys.push("" + this._keys[slot]);
            }

            return keys;
        }

        return this._keys.slice(0);
    }
}

// `slots` in the order of what `numbers` holds at each, no two the same: a heap sort, in place
function __sortSlots<S = int>(slots: S[], numbers: number[]): void {
    const count: int = slots.length;
    for (let root: int = (count >> 1) - 1; root >= 0; root--) __siftSlot<S>(slots, numbers, root, count);
    for (let end: int = count - 1; end > 0; end--) {
        [slots[0], slots[end]] = [slots[end], slots[0]];
        __siftSlot<S>(slots, numbers, 0, end);
    }
}

function __siftSlot<S = int>(slots: S[], numbers: number[], from: int, end: int): void {
    let root = from;
    while (root * 2 + 1 < end) {
        let child = root * 2 + 1;
        if (child + 1 < end && numbers[slots[child]] < numbers[slots[child + 1]]) child++;
        if (numbers[slots[root]] >= numbers[slots[child]]) return;
        [slots[root], slots[child]] = [slots[child], slots[root]];
        root = child;
    }
}

// `{ ...source }` where the object made is a dictionary: source's entries copied into target, in order (the
// compiler calls it for a spread of a dictionary). A function of its own, not a member: it is made only for
// the types it is used with, so under -mm=own a dictionary of objects, which can't be copied, fails only
// where one is spread.
// `__fits<string, __StringArrayType<T>>("")`: true of a T that is `string[]`
// (not of an `any`, which extends everything: its values were read as arrays of strings, TypeScriptCompiler#2337)
type __StringArrayType<T> = [T] extends [string[]] ? ([string[]] extends [T] ? ([number] extends [T] ? number : string) : number) : number;

// a copy of an array of strings, each string copied
// (generic, as every function of this file: one made in each program, not a symbol of the library too, which a debug
// link found twice)
function __copyStrings<S = string>(a: S[]): S[] {
    const c: S[] = [];
    for (const s of a) c.push(s);
    return c;
}

function objectDictionaryAssign<T>(target: ObjectDictionary<T>, source: ObjectDictionary<T>) {
    for (const k in source) {
        target[k] = source[k];
    }
}

// `Object.values(d)` and `Object.entries(d)` of a dictionary: its values, or its [key, value] pairs, in the
// order its entries were added (the compiler calls them). Functions of their own, as objectDictionaryAssign,
// so that under -mm=own a dictionary of objects, which can't be copied out, fails only where one is used; a
// dictionary of arrays (`Record<string, string[]>`) gives copies of them (@copies, TypeScriptCompiler#2026).
@copies
function objectDictionaryValues<T>(d: ObjectDictionary<T>): T[] {
    const r: T[] = [];
    for (const k in d) {
        // -mm=own: a value has one owner, the dictionary, so what is given is a copy: of an array of values by
        // @copies, of an array of strings element by element (TypeScriptCompiler#2026)
        if (__MEMORY_MODEL__ != "own") {
            // (what the dictionary holds, not a copy: a write to it is seen there, TypeScriptCompiler#2398)
            let v = <T>d[k];
            r.push(v);
        } else {
            if (__fits<string, __StringArrayType<T>>("")) {
                r.push(<T>__copyStrings(<string[]>d[k]));
            }

            if (__fits<number, __StringArrayType<T>>(0)) {
                let v = <T>d[k];
                r.push(v);
            }
        }
    }

    return r;
}

@copies
function objectDictionaryEntries<T>(d: ObjectDictionary<T>): [string, T][] {
    const r: [string, T][] = [];
    for (const k in d) {
        // (as objectDictionaryValues)
        if (__MEMORY_MODEL__ != "own") {
            // (what the dictionary holds, not a copy: a write to it is seen there, TypeScriptCompiler#2398)
            let v = <T>d[k];
            r.push([k, v]);
        } else {
            if (__fits<string, __StringArrayType<T>>("")) {
                r.push([k, <T>__copyStrings(<string[]>d[k])]);
            }

            if (__fits<number, __StringArrayType<T>>(0)) {
                let v = <T>d[k];
                r.push([k, v]);
            }
        }
    }

    return r;
}

// `Object.fromEntries(entries)`: a dictionary of the [key, value] pairs, in their order, a later value of a
// key in place of an earlier one (the compiler calls it, T the pairs' value type). A key is its text.
@copies
function objectDictionaryFromEntries<T, E>(entries: E): ObjectDictionary<T> {
    const d = new ObjectDictionary<T>();
    for (const e of entries) {
        let v = <T>e[1];
        d["" + e[0]] = v;
    }

    return d;
}

namespace __Iterator
{
    // example how to restrict to iterators only
    // function *take<TIter extends { next(): {value: any, done: boolean} >(iter: TIter, limit: index) {

    // The lazy helpers take their source over, as in JavaScript: under -mm=own `@keeps` makes the
    // generator's state own `iter` (and the callback), so `const seq = g().map(f)` may be kept. The
    // other models ignore it.
    // `limit` is a number, as in JavaScript: `take(Infinity)` takes everything, where an index made
    // of Infinity is no particular count.
    @keeps("iter")
    function *take<TIter extends { next(): {value: any, done: boolean} } >(iter: TIter, limit: number) {
        let count = 0;
        for (const v of iter) {
            if (count ++ >= limit) 
                break;
            yield v;
        }
    }

    @keeps("iter")
    function *drop<TIter extends { next(): {value: any, done: boolean} } >(iter: TIter, limit: number) {
        let count = 0;
        for (const v of iter) {
            if (count++ < limit)
                continue;
            yield v;
        }
    }

    type ElementType<T> = T extends { next(): {value: infer TElem, done: boolean} } ? TElem : never;  
    function every<TIter extends { next(): {value: any, done: boolean} }>(iter: TIter, callbackFn: (e: ElementType<TIter>) => boolean): boolean {
        for (const v of iter) {
            if (!callbackFn(v)) 
                return false;
        }

        return true;
    }    

    @keeps("iter", "callbackFn")
    function *filter<TIter extends { next(): {value: any, done: boolean} }>(iter: TIter, callbackFn: (e: ElementType<TIter>) => boolean) {
        for (const v of iter) {
            if (!callbackFn(v)) 
                continue;
            yield v;
        }
    }      

    function find<TIter extends { next(): {value: any, done: boolean} }>(iter: TIter, callbackFn: (e: ElementType<TIter>) => boolean): ElementType<TIter> | undefined {
        for (const v of iter) if (callbackFn(v)) return v;
        return undefined;
    }    

    function forEach<TIter extends { next(): {value: any, done: boolean} }>(iter: TIter, callbackFn: (e: ElementType<TIter>) => void) {
        for (const v of iter) callbackFn(v);
    }     

    @keeps("iter", "callbackFn")
    function *map<TIter extends { next(): {value: any, done: boolean} }, R>(iter: TIter, callbackFn: (e: ElementType<TIter>) => R) {
        for (const v of iter) yield callbackFn(v);
    }

    function reduce<TIter extends { next(): {value: any, done: boolean} }, V = ElementType<TIter>>(iter: TIter, callbackFn: (v: V, t: ElementType<TIter>) => V, initial?: V) {
        // a V, not the `any` that `?? iter.next().value` gives: boxed into an any, the initial
        // value is one -mm=own cannot follow
        let result: V = initial ?? iter.next().value;
        for (const v of iter) result = callbackFn(result, v);
        return result;
    }

    function some<TIter extends { next(): {value: any, done: boolean} }>(iter: TIter, callbackFn: (e: ElementType<TIter>) => boolean): boolean {
        for (const v of iter) {
            if (callbackFn(v)) 
                return true;
        }

        return false;
    }      

    function toArray<TIter extends { next(): {value: any, done: boolean} }>(iter: TIter) {
        let result: ElementType<TIter>[] = [];
        for (const v of iter) result.push(v);
        return result;
    }
}

// WeakRef<T> is the compiler's own (own spec 84), under gc, own and none. WeakMap and WeakSet stay
// gc only: their entries keep this collector link, whose GC_* call the compiler rejects under any
// other model. The collector clears the link.

// The address an object is known by in a weak table. A value typed `object` is boxed as `any`, and
// every conversion of an instance to `object` makes a new box (TypeScriptCompiler#1196), so its
// address is read from the box: a class instance, an array or an object literal is one pointer, an interface is its
// vtable and then the instance. Anything else in a box (a tuple held by value, a function)
// has no address of its own: the box is the key then, and only the same `object` value finds it.
function __weakKeyAddress<K>(key: K): index {
    let boxed: object = <object>key;
    const box: Reference<[size: index, type: string, first: index, second: index]> = Deref(<Reference<Opaque>>Ref(boxed));
    // (and a symbol, a valid weak key since ES2023: what it holds is the same for each box of it, TypeScriptCompiler#1908)
    if (box.type == "class" || box.type == "array" || box.type == "object" || box.type == "symbol") {
        return box.first;
    }

    if (box.type == "interface") {
        return box.second;
    }

    return <index><Opaque>boxed;
}

class GcWeakLink<T extends object> {
    // The target's address complemented, as gc.h's GC_HIDE_POINTER does: a plain pointer here is
    // one the collector finds when it scans this object, and it then keeps the target alive, so
    // the link was never cleared. The collector sets this to 0 when the target goes.
    private _hidden: index;

    constructor(target: T) {
        const address = __weakKeyAddress(target);
        this._hidden = ~address;
        GC_general_register_disappearing_link(<Reference<Opaque>>Ref(this._hidden), <Opaque>address);
    }

    // whether the target is still there; for a T of `object` the only question to ask, as the
    // address is the instance's, not a box's
    alive(): boolean {
        return this._hidden != 0;
    }

    deref(): T | undefined {
        const hidden = this._hidden;
        if (hidden == 0) {
            return undefined;
        }
        return <T><Opaque>(~hidden);
    }
}

// what a WeakMap keeps for a key: a weak reference to the key, which says whether it is still alive,
// and the value
class WeakMapEntry<K extends object, V> {
    public values: V[];

    constructor(public ref: GcWeakLink<K>, value: V) {
        this.values = [value];
    }
}

// gc only, as its link is. Keys are objects, compared by identity. The table is keyed by the key's
// address complemented (see GcWeakLink), so it does not hold the key: the collector clears the entry's
// link when the key goes, and the entry is then as if deleted. The collector does not move objects,
// so an address stays the key's for as long as it lives; one reused by a later object finds a dead
// entry and replaces it. The values are held strongly: a value that refers to its own key keeps that
// key alive, as the collector has no ephemerons.
class WeakMap<K extends object = object, V = any> {
    // JSON.stringify writes it as {}, as JavaScript does, not by its fields (TypeScriptCompiler#1957)
    _jsonAsEmpty(): boolean {
        return true;
    }

    private table: Map<index, WeakMapEntry<K, V>>;
    // the size at which `set` next looks for dead entries; doubles with what stays, so a run of sets
    // does linear work overall
    private sweepAt: int;

    constructor(entries?: [K, V][]) {
        this.table = new Map<index, WeakMapEntry<K, V>>();
        this.sweepAt = 32;
        if (entries != undefined) {
            for (const [key, value] of entries) {
                this.set(key, value);
            }
        }
    }

    get(key: K): V | undefined {
        const entry = this.table.get(this.hide(key));
        if (entry == undefined || !entry.ref.alive()) {
            return undefined;
        }

        return entry.values[0];
    }

    set(key: K, value: V) {
        if (this.table.size >= this.sweepAt) {
            this.sweep();
        }

        this.table.set(this.hide(key), new WeakMapEntry<K, V>(new GcWeakLink<K>(key), value));
        return this;
    }

    has(key: K): boolean {
        const entry = this.table.get(this.hide(key));
        return entry != undefined && entry.ref.alive();
    }

    delete(key: K): boolean {
        const present = this.has(key);
        this.drop(this.hide(key));
        return present;
    }

    private hide(key: K): index {
        return ~__weakKeyAddress(key);
    }

    // Takes the entry out. Map leaves a deleted entry in its slot until the slot is used again, so
    // the entry lets go of its value first: otherwise it would keep the value alive.
    private drop(hidden: index) {
        const entry = this.table.get(hidden);
        if (entry != undefined) {
            entry.values = [];
            this.table.delete(hidden);
        }
    }

    private sweep() {
        const dead: index[] = [];
        for (const [hidden, entry] of this.table) {
            if (!entry.ref.alive()) {
                dead.push(hidden);
            }
        }

        for (const hidden of dead) {
            this.drop(hidden);
        }

        this.sweepAt = this.table.size * 2;
        if (this.sweepAt < 32) {
            this.sweepAt = 32;
        }
    }
}

// gc only: a WeakMap with nothing to say about each key
class WeakSet<K extends object = object> {
    // JSON.stringify writes it as {}, as JavaScript does, not by its fields (TypeScriptCompiler#1957)
    _jsonAsEmpty(): boolean {
        return true;
    }

    private keys: WeakMap<K, boolean>;

    constructor(values?: K[]) {
        this.keys = new WeakMap<K, boolean>();
        if (values != undefined) {
            for (const value of values) {
                this.keys.set(value, true);
            }
        }
    }

    add(value: K) {
        this.keys.set(value, true);
        return this;
    }

    has(value: K): boolean {
        return this.keys.has(value);
    }

    delete(value: K): boolean {
        return this.keys.delete(value);
    }
}

// what a FinalizationRegistry keeps for each registration, beside its held value: the target and the
// unregister token, both weakly
class FinalizationEntry<T extends object> {
    constructor(public target: WeakRef<T>, public token: WeakRef<T> | null) {
    }
}

// Calls cleanupCallback with the held value of each registered target that has gone, as in
// JavaScript, through the compiler's WeakRef: under gc, own and none, not rc. A target goes when the
// collector frees it (gc), when its owner gives it up (own), or never (none, which frees nothing).
// There is no event loop to run the callbacks on their own, and the collector cannot run TypeScript
// in the middle of an allocation, so they run when the registry is next used: by register(),
// unregister() or cleanupSome(), and never during one of the program's own statements. JavaScript
// promises no more: a callback may run late, or not at all.
// H is the held value's type and T the targets' class; the unregister token is a T too, often the
// target itself, and is held weakly, as the target is.
class FinalizationRegistry<H, T extends object> {
    // entries[i] is registration i, heldValues[i] its held value: apart, so that under -mm=own a
    // held value is moved out to its callback whole, not lent from an entry
    private entries: FinalizationEntry<T>[] = [];
    private heldValues: H[] = [];

    constructor(private cleanupCallback: (heldValue: H) => void) {
    }

    public register(target: T, heldValue: H, unregisterToken?: T): void {
        this.cleanupSome();
        const token = unregisterToken != undefined ? new WeakRef(unregisterToken) : null;
        this.entries.push(new FinalizationEntry<T>(new WeakRef(target), token));
        this.heldValues.push(heldValue);
    }

    // forgets every registration made with this token, so its callback never runs; true if any
    public unregister(unregisterToken: T): boolean {
        this.cleanupSome();
        let removed = false;
        let i = 0;
        while (i < this.entries.length) {
            if (this.hasToken(i, unregisterToken)) {
                this.removeAt(i);
                removed = true;
            } else {
                i++;
            }
        }

        return removed;
    }

    // Calls the callback, or `callback` when given, for each target that has gone (from the TC39
    // proposal; not in every engine). The gone values are taken out first and called after, so a
    // callback may register again.
    public cleanupSome(callback?: (heldValue: H) => void): void {
        const gone: H[] = [];
        let i = 0;
        while (i < this.entries.length) {
            if (this.isGone(i)) {
                gone.push(this.removeAt(i));
            } else {
                i++;
            }
        }

        if (callback) {
            while (gone.length > 0) callback(gone.shift());
        } else {
            while (gone.length > 0) this.cleanupCallback(gone.shift());
        }
    }

    // in a method of its own, so that no pointer to a live target is left in the caller's frame,
    // where the collector's conservative scan of the stack would find it and keep the target
    private isGone(index: int): boolean {
        return this.entries[index].target.deref() == undefined;
    }

    // whether the entry at `index` was made with this token; a method of its own, so that under
    // -mm=own the entry is not borrowed past the test
    private hasToken(index: int, unregisterToken: T): boolean {
        const token = this.entries[index].token;
        return token != null && token.deref() === unregisterToken;
    }

    // Registration `index` taken out, its held value given back: each array's element exchanged with
    // its last and popped, which moves it (under -mm=own a copy would have two owners). The order of
    // the rest does not matter.
    private removeAt(index: int): H {
        const last = this.entries.length - 1;
        if (index != last) {
            [this.entries[index], this.entries[last]] = [this.entries[last], this.entries[index]];
            [this.heldValues[index], this.heldValues[last]] = [this.heldValues[last], this.heldValues[index]];
        }

        this.entries.pop();
        return this.heldValues.pop();
    }
}

// What `using` gives back at the end of its block (TypeScriptCompiler#2386)
interface Disposable {
    [Symbol.dispose](): void;
}

interface AsyncDisposable {
    [Symbol.asyncDispose](): Promise<void>;
}

// Resources disposed together, last added first, as in JavaScript: by `using stack = new
// DisposableStack()` at the end of the block, or by dispose(). A resource that throws does not stop
// the rest; when more than one throws, dispose() throws a SuppressedError that holds the newest
// error and the one it hid. Once disposed, use, adopt, defer and move throw a ReferenceError.
// X only keeps the class out of a program that does not use it (see sleep). Under -mm=own use() of
// an object is refused, as it both keeps the object and gives it back; defer(), and adopt() of a
// value that is copied, are there.
class DisposableStack<X = int> {
    // what disposing each resource calls, in the order they were added: under -mm=own defer() keeps
    // its callback here as it is
    private resources: (() => void)[] = [];
    private isDisposed = false;

    public get disposed(): boolean {
        return this.isDisposed;
    }

    // `value`, to be disposed with the stack
    public use<T>(value: T): T {
        this.expectNotDisposed();
        this.resources.push(() => value[Symbol.dispose]());
        return value;
    }

    // `value`, given to onDispose when the stack is disposed: for what has no [Symbol.dispose]()
    public adopt<T>(value: T, onDispose: (value: T) => void): T {
        this.expectNotDisposed();
        this.resources.push(() => onDispose(value));
        return value;
    }

    // onDispose, called when the stack is disposed; the stack keeps it
    @keeps("onDispose")
    public defer(onDispose: () => void): void {
        this.expectNotDisposed();
        this.resources.push(onDispose);
    }

    // a new stack with all of this one's resources; this one is left disposed, with none
    public move(): DisposableStack<X> {
        this.expectNotDisposed();
        const moved = new DisposableStack<X>();
        moved.resources = this.resources;
        this.resources = [];
        this.isDisposed = true;
        return moved;
    }

    // also [Symbol.dispose](), which is the method named `dispose` here: `using` calls this
    public dispose(): void {
        if (this.isDisposed) {
            return;
        }

        this.isDisposed = true;
        let failed = false;
        let failure: any;
        while (this.resources.length > 0) {
            const dispose = this.resources.pop();
            try {
                dispose();
            } catch (e) {
                if (failed) {
                    failure = new SuppressedError(e, failure, "An error was suppressed during disposal");
                } else {
                    failure = e;
                    failed = true;
                }
            }
        }

        if (failed) {
            throw failure;
        }
    }

    private expectNotDisposed(): void {
        if (this.isDisposed) {
            throw new ReferenceError("DisposableStack already disposed");
        }
    }
}

// JSX's default factory: a .tsx file's `<div class="a">{x}</div>` is `h("div", { class: "a" }, x)`, and
// where the program declares no `h` of its own the compiler calls this one (JsxElement and the fragment:
// see lib.ts). It is not named `h` here: a program's own `h` would merge with it. A tag that is a function
// is a component, called with the attributes and the children, `Item(props, children)`, as its parameters
// take them: `() => ...`,
// `(props: { name: string }) => ...` and `(props, children: any[]) => ...` are all components. What it
// returns is the element; anything else (a string, a number, an array) becomes a fragment of it.
// Generic, so that a component is called as it is typed and each child keeps its type until it is
// put among the element's children. Not under -mm=own: the element keeps its children.
function __jsx_h<T, P, C extends any[]>(tag: T, props: P, ...children: C) {
    const items: any[] = [];
    for (const child of children) {
        __jsxAddChild(items, child);
    }

    if (typeof tag == "function") {
        const component = tag as (props: P, children: any[]) => ReturnType<T>;
        return __jsxAsElement(component(props, items));
    }

    if (typeof tag == "string") {
        return new JsxElement(tag, props, items);
    }

    return new JsxElement("", null, items);
}

// what a component returned, as an element
function __jsxAsElement<R>(result: R) {
    // an instance's `typeof` is "class" here
    if (typeof result == "class") {
        if (result instanceof JsxElement) {
            return result;
        }
    }

    const items: any[] = [];
    __jsxAddChild(items, result);
    return new JsxElement("", null, items);
}

// a child among `items`: an array's items each, nothing of null, undefined and a boolean
function __jsxAddChild<V>(items: any[], child: V) {
    if (Array.isArray(child)) {
        for (const item of child) {
            __jsxAddChild(items, item);
        }
    } else if (child === null || child === undefined || typeof child == "boolean") {
        // React leaves them out: `{cond && <b />}`
    } else {
        items.push(child);
    }
}
