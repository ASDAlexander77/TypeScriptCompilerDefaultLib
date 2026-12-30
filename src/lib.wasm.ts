/// <reference path="types/lib.types.d.ts" />

// The OS layer for wasm32-unknown-unknown and wasm64-unknown-unknown: the counterpart of
// lib.linux.ts and lib.win32.ts. These targets have no C library. tslang links a wasm program with
// --allow-undefined, so every C function the library calls is an import from the `env` module and
// the host that instantiates the module (a JavaScript runtime) implements it. Only functions are
// imported that way: undefined data is never resolved, so nothing here declares a C variable (on
// Linux gettimezone reads libc's `timezone`; here it asks the host).
//
// struct tm is the nine ints alone: the host writes and reads only those.

type time_t = long;

// returns int, as the snprintf tslang itself calls for number-to-string: wasm-ld checks that the
// two declarations agree
@varargs
@nodrops declare function snprintf(out: Ref<char>, n: index, format: string): int;

// The functions below are used by the names core/core.os.d.ts declares: @dllname keeps them, where an exported name
// otherwise carries its module (TypeScriptCompiler #1577).
@dllname("convertNumber")
export function convertNumber(bufferSize: int, format: string, value: number): string
{
    let buffer : char[] = [];
    buffer.length = bufferSize;
    const s: Ref<char> = Ref(buffer[0]);
    snprintf(s, bufferSize, format, value);
    return <string><Opaque>s;
}

// `value: long` as core.os.d.ts declares it (wasm-ld checks the signatures); its callers' formats
// are %d, so it is passed on as an int
@dllname("convertInteger")
export function convertInteger(bufferSize: int, format: string, value: long): string
{
    let buffer : char[] = [];
    buffer.length = bufferSize;
    const s: Ref<char> = Ref(buffer[0]);
    snprintf(s, bufferSize, format, <i32>value);
    return <string><Opaque>s;
}

// Date & Time
@dllname("init_time")
export function init_time() {
}

// milliseconds since the epoch (Date.now())
@nodrops declare function tslang_wasm_now(): number;
@dllname("getMilliseconds")
export function getMilliseconds(): i64 {
    return <i64>tslang_wasm_now();
}

type tm = [tm_sec: i32, tm_min: i32, tm_hour: i32, tm_mday: i32, tm_mon: i32, tm_year: i32, tm_wday: i32, tm_yday: i32, tm_isdst: i32];

// seconds since the epoch, or -1; tm_year counts from 1900 and tm_mon from 0, as in C
@nodrops declare function timegm(tv: Reference<tm>): long;
@nodrops declare function parse_date(text: string): long;
// Date.parse: outside the range of dates for a text that is none. A host gives -1 for it, which is the last millisecond
// of 1969 too: that one has ".999" in its text, and with ".998" in place of it is -2, where a text that is no date stays -1
@dllname("timeOfText")
export function timeOfText(text: string): long {
    const time = parse_date(text);
    if (time != -1)
    {
        return time;
    }

    for (let i = 0; i + 3 < text.length; i++)
    {
        if (text[i] == "." && text[i + 1] == "9" && text[i + 2] == "9" && text[i + 3] == "9")
        {
            let before = "";
            for (let j = 0; j < text.length; j++)
            {
                before += j == i + 3 ? "8" : text[j];
            }

            return parse_date(before) == -2 ? time : -8640000000000001;
        }
    }

    return -8640000000000001;
}

// a host's -1 is the last second of 1969, but for a year no date has
function __isNoTime(sec: long, year: i32): boolean {
    return sec == -1 && (year > 200000 || year < -200000);
}

@dllname("makegmtime")
export function makegmtime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64 {
    let tm1: tm = [seconds, minutes, hour, day, month, year, 0, 0, 0];
    const sec = timegm(Ref(tm1));
    if (__isNoTime(sec, year))
    {
        return sec;
    }

    return sec * 1000 + milliseconds;
}

@nodrops declare function mktime(tv: Reference<tm>): long;
@dllname("maketime")
export function maketime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64 {
    let tm1: tm = [seconds, minutes, hour, day, month, year, 0, 0, -1];
    const sec = mktime(Ref(tm1));
    if (__isNoTime(sec, year))
    {
        return sec;
    }

    return sec * 1000 + milliseconds;
}

@nodrops declare function gmtime_r(time: Reference<time_t>, tm: Reference<tm>) : Reference<tm>;
@nodrops declare function localtime_r(time: Reference<time_t>, tm: Reference<tm>) : Reference<tm>;
// the whole seconds of a time in ms: those before it, for one before 1970 too
function __secondsOf(time: long): long {
    const seconds: long = time / 1000;
    return seconds * 1000 > time ? seconds - 1 : seconds;
}

function c_time(time: long, isUtc: boolean): tm {
    let tmDest: tm = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let timeInSec: time_t = __secondsOf(time);
    if (isUtc) {
        gmtime_r(Ref(timeInSec), Ref(tmDest));
    } else {
        localtime_r(Ref(timeInSec), Ref(tmDest));
    }

    return tmDest;
}

@dllname("gmtime_tm")
export function gmtime_tm(time: long): tm {
    return c_time(time, true);
}

@dllname("localtime_tm")
export function localtime_tm(time: long): tm {
    return c_time(time, false);
}

// no waiting here: the timers run in their order at once
@dllname("sleep_ms")
export function sleep_ms(ms: i32): void {
}

// seconds west of UTC, as libc's `timezone`
@nodrops declare function tslang_wasm_timezone(): i32;
@dllname("gettimezone")
export function gettimezone(): i32 {
    return tslang_wasm_timezone();
}

// returns `buffer`: a pointer, not copied
@nodrops declare function ctime_r(time: Reference<time_t>, buffer: Ref<char>): Opaque;
@dllname("timestamp_to_string")
export function timestamp_to_string(maxsize: index, time: long): string {
    let timeInSec: time_t = __secondsOf(time);
    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const result = ctime_r(Ref(timeInSec), s);
    return <string><Opaque>s;
}

@nodrops declare function asctime_r(time: Reference<tm>, buffer: Ref<char>): Opaque;
@dllname("time_to_string")
export function time_to_string(maxsize: index, time: long, isUtc: boolean): string {
    let tm = c_time(time, isUtc);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const result = asctime_r(Ref(tm), s);
    return <string><Opaque>s;
}

@nodrops declare function strftime(out: Ref<char>, maxsize: index, format: string, tm: Reference<tm>): index;
@dllname("time_format")
export function time_format(maxsize: index, format: string, time: long, isUtc: boolean): string {
    let tm = c_time(time, isUtc);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const len = strftime(s, maxsize, format, Ref(tm));
    return <string><Opaque>s;
}

// the host has one locale: the format is the same whatever `locale` names
@dllname("time_format_locale")
export function time_format_locale(maxsize: index, format: string, time: long, locale: string, isUtc: boolean): string {
    return time_format(maxsize, format, time, isUtc);
}

// performance.now() (core/core.os.d.ts): the host's clock is the only one here, in whole milliseconds
@dllname("monotonicMilliseconds")
export function monotonicMilliseconds(): number
{
    return tslang_wasm_now();
}

// an Error's stack (core/core.os.d.ts): wasm has no stack to walk, so an Error's `stack` is its first line alone
@dllname("error_stack_capture")
export function error_stack_capture(pcs: Opaque, max: int): int
{
    return 0;
}

@dllname("error_stack_text")
export function error_stack_text(pcs: Opaque, count: int): int
{
    return 0;
}
