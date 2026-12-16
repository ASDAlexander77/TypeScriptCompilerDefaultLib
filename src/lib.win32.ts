/// <reference path="types/lib.types.d.ts" />

const LC_TIME = 5;
type errno_t = i32;
type time_t = long; 

// locale
@nodrops declare function _create_locale (category: int, locale: string): Opaque;
@nodrops declare function _free_locale (locale: Opaque): void;
// LC_TIME

@varargs
@nodrops declare function sprintf_s(out: string, n: index, format: string): void;

// The functions below are used by the names core/core.os.d.ts declares: @dllname keeps them, where an exported name
// otherwise carries its module (TypeScriptCompiler #1577).
@dllname("convertNumber")
export function convertNumber(bufferSize: int, format: string, value: number): string
{
    //return convertf(bufferSize, format, value);
    let buffer : char[] = [];
    buffer.length = bufferSize;
    const s = <string> <Opaque> Ref(buffer[0]);
    sprintf_s(s, bufferSize, format, value);
    return s;
}

@dllname("convertInteger")
export function convertInteger(bufferSize: int, format: string, value: i32): string
{
    //return convertf(bufferSize, format, value);
    let buffer : char[] = [];
    buffer.length = bufferSize;
    const s = <string> <Opaque> Ref(buffer[0]);
    sprintf_s(s, bufferSize, format, value);
    return s;
}

// Date & Time
@nodrops declare function _tzset();
@dllname("init_time")
export function init_time() {
    _tzset();
}

type timeval64 = [tv_sec: i64, tv_usec: i32];
@nodrops declare function _timespec64_get(tv: Reference<timeval64>, base: int): int;

const TIME_UTC = 1;
@dllname("getMilliseconds")
export function getMilliseconds(): i64 {
    let timestamp: timeval64 = [0, 0];
    const retBase = _timespec64_get(Ref(timestamp), TIME_UTC);
    return timestamp.tv_sec * 1000 + timestamp.tv_usec / 1000000;
}

type tm = [tm_sec: i32, tm_min: i32, tm_hour: i32, tm_mday: i32, tm_mon: i32, tm_year: i32, tm_wday: i32, tm_yday: i32, tm_isdst: i32];
@nodrops declare function _mkgmtime64(tv: Reference<tm>): long;
@dllname("makegmtime")
export function makegmtime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64 {
    let tm1: tm = [seconds, minutes, hour, day, month, year, 0, 0, 0];
    const sec = _mkgmtime64(Ref(tm1));
    if (sec == -1)
    {
        // error
        return sec;
    }

    return sec * 1000 + milliseconds; // return ms
}

@nodrops declare function _mktime64(tv: Reference<tm>): long;
@dllname("maketime")
export function maketime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64 {
    // tm_isdst -1: a local time is in daylight saving time or not as the date says (0 would read
    // a summer date as standard time, an hour off)
    let tm1: tm = [seconds, minutes, hour, day, month, year, 0, 0, -1];
    const sec = _mktime64(Ref(tm1));
    if (sec == -1)
    {
        // error
        return sec;
    }

    return sec * 1000 + milliseconds; // return ms
}

@nodrops declare function _gmtime64_s(tm: Reference<tm>, time: Reference<time_t>) : errno_t;
@dllname("gmtime_tm")
export function gmtime_tm(time: long): tm {
    let tmDest: tm = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let timeInSec: long = time / 1000;
    const error = _gmtime64_s(Ref(tmDest), Ref(timeInSec));
    return tmDest; // return ms
}

@nodrops declare function _localtime64_s(tm: Reference<tm>, time: Reference<time_t>) : errno_t;
@dllname("localtime_tm")
export function localtime_tm(time: long): tm {
    let tmDest: tm = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let timeInSec: long = time / 1000;
    const error = _localtime64_s(Ref(tmDest), Ref(timeInSec));
    return tmDest; // return ms
}

@nodrops declare function _get_timezone(time: Reference<i32>): int;
@dllname("gettimezone")
export function gettimezone(): i32 {
    let time = 0;
    const error = _get_timezone(Ref(time));
    return time;
}

// errno_t, not a string: declared `string`, a nonzero error would be copied as one
@nodrops declare function _ctime64_s(buffer: string, numberOfElements: index, time: Reference<time_t>): int;
@dllname("timestamp_to_string")
export function timestamp_to_string(maxsize: index, time: long): string {
    let timeInSec: time_t = time / 1000;
    let buffer : char[] = [];
    buffer.length = maxsize;
    const s = <string> <Opaque> Ref(buffer[0]);
    const error = _ctime64_s(s, maxsize, Ref(timeInSec));
    return s;
}

// errno_t
@nodrops declare function asctime_s(buffer: string, numberOfElements: index, time: Reference<tm>): int;
@dllname("time_to_string")
export function time_to_string(maxsize: index, time: long, isUtc: boolean): string {
    let tm = isUtc ? gmtime_tm(time) : localtime_tm(time);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s = <string> <Opaque> Ref(buffer[0]);    
    const error = asctime_s(s, maxsize, Ref(tm));
    return s;
}

@nodrops declare function strftime(out: string, maxsize: index, format: string, tm: Reference<tm>): index;
@dllname("time_format")
export function time_format(maxsize: index, format: string, time: long, isUtc: boolean): string {
    let tm = isUtc ? gmtime_tm(time) : localtime_tm(time);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s = <string> <Opaque> Ref(buffer[0]);
    const len = strftime(s, maxsize, format, Ref(tm));
    return s;
}

@nodrops declare function _strftime_l(out: string, maxsize: index, format: string, tm: Reference<tm>, locale: Opaque): index;
@dllname("time_format_locale")
export function time_format_locale(maxsize: index, format: string, time: long, locale: string, isUtc: boolean): string {
    let tm = isUtc ? gmtime_tm(time) : localtime_tm(time);

    const locale_t = _create_locale(LC_TIME, locale);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s = <string> <Opaque> Ref(buffer[0]);
    const len = _strftime_l(s, maxsize, format, Ref(tm), locale_t);

    _free_locale(locale_t);

    return s;
}

// an Error's stack (core/core.os.d.ts): the wrappers capture the return addresses and name them (wrappers/os.cpp)
@nodrops declare function tslang_stack_capture(pcs: Opaque, max: int): int;
@nodrops declare function tslang_stack_text(pcs: Opaque, count: int): int;

@dllname("error_stack_capture")
export function error_stack_capture(pcs: Opaque, max: int): int
{
    return tslang_stack_capture(pcs, max);
}

@dllname("error_stack_text")
export function error_stack_text(pcs: Opaque, count: int): int
{
    return tslang_stack_text(pcs, count);
}
