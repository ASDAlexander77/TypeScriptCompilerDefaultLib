// @nodrops: lib.win32.ts and lib.linux.ts define these, and none gives back or overwrites anything a
// caller holds. Without it a declaration whose signature is not all scalars is taken to drop, and
// under -mm=own so is every Date method that calls one: a global Date lent to `d.getMonth()` was an
// error. The scalar ones too: a scalar declaration is taken as no-drops only in a module no function
// value can escape from, and the library, which declares non-scalar functions, is not one.
// @owned: these return a string their caller owns under -mm=rc and -mm=own - each body returns `s`, a view of
// its local char[], and a view the function returns is copied there (#481), so the caller is given
// a string of its own at +1. Unmarked, they were C functions to their callers: the result was
// copied again and the function's own string never given back (`toFixed` leaked one per call).
@nodrops @owned declare function convertNumber(bufferSize: int, format: string, value: number): string;
@nodrops @owned declare function convertInteger(bufferSize: int, format: string, value: long): string;

// An Error's stack: the return addresses it was made from, and their text below its first line (into the os
// result buffer, wrappers/os.cpp). lib.win32.ts and lib.linux.ts call the wrappers; lib.wasm.ts has none (0).
@nodrops declare function error_stack_capture(pcs: Opaque, max: int): int;
@nodrops declare function error_stack_text(pcs: Opaque, count: int): int;

@nodrops declare function init_time();

@nodrops declare function getMilliseconds(): i64;

// milliseconds with their fraction since some moment, on a clock that only goes forward: performance.now(). lib.wasm.ts
// has the host's clock alone, in whole milliseconds
@nodrops declare function monotonicMilliseconds(): number;

@nodrops declare function maketime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64;
@nodrops declare function timeOfText(text: string): long;
@nodrops declare function makegmtime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64;

type tm = [tm_sec: i32, tm_min: i32, tm_hour: i32, tm_mday: i32, tm_mon: i32, tm_year: i32, tm_wday: i32, tm_yday: i32, tm_isdst: i32];
@nodrops declare function localtime_tm(time: long): tm;
@nodrops declare function gmtime_tm(time: long): tm;

@nodrops declare function gettimezone(): i32;

// waits `ms` milliseconds (the timers, lib.ts); lib.wasm.ts has nothing to wait with, and does not
@nodrops declare function sleep_ms(ms: i32): void;

@nodrops @owned declare function timestamp_to_string(maxsize: index, time: long): string;
@nodrops @owned declare function time_to_string(maxsize: index, time: long, isUtc: boolean): string;
@nodrops @owned declare function time_format(maxsize: index, format: string, time: long, isUtc: boolean): string;
@nodrops @owned declare function time_format_locale(maxsize: index, format: string, time: long, locale: string, isUtc: boolean): string;