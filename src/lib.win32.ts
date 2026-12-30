/// <reference path="types/lib.types.d.ts" />

const LC_TIME = 5;
type errno_t = i32;
type time_t = long; 

// locale
@nodrops declare function _create_locale (category: int, locale: string): Opaque;
@nodrops declare function _free_locale (locale: Opaque): void;
// LC_TIME

@varargs
@nodrops declare function sprintf_s(out: Ref<char>, n: index, format: string): void;

// The functions below are used by the names core/core.os.d.ts declares: @dllname keeps them, where an exported name
// otherwise carries its module (TypeScriptCompiler #1577).
@dllname("convertNumber")
export function convertNumber(bufferSize: int, format: string, value: number): string
{
    //return convertf(bufferSize, format, value);
    let buffer : char[] = [];
    buffer.length = bufferSize;
    const s: Ref<char> = Ref(buffer[0]);
    sprintf_s(s, bufferSize, format, value);
    return <string><Opaque>s;
}

@dllname("convertInteger")
export function convertInteger(bufferSize: int, format: string, value: i32): string
{
    //return convertf(bufferSize, format, value);
    let buffer : char[] = [];
    buffer.length = bufferSize;
    const s: Ref<char> = Ref(buffer[0]);
    sprintf_s(s, bufferSize, format, value);
    return <string><Opaque>s;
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
// the whole seconds of a time in ms: those before it, for one before 1970 too
function __secondsOf(time: long): long {
    const seconds: long = time / 1000;
    return seconds * 1000 > time ? seconds - 1 : seconds;
}

// The calendar in UTC, by arithmetic: the C library of Windows has no time before 1970 (TypeScriptCompiler#1762)
// (a `/` of two integers keeps its fraction)
function __whole(dividend: long, divisor: long): long {
    return <long>(dividend / divisor);
}

function __daysBefore(year: long, month: long, day: long): long {
    let y: long = year + __whole(month, 12);
    let m: long = month % 12;
    if (m < 0) {
        m += 12;
        y--;
    }

    // years from March: the leap day is the last of one
    const march: long = m < 2 ? y - 1 : y;
    const era = __whole(march >= 0 ? march : march - 399, 400);
    const yearOfEra: long = march - era * 400;
    const dayOfYear = __whole(153 * (m < 2 ? m + 10 : m - 2) + 2, 5);
    return era * 146097 + yearOfEra * 365 + __whole(yearOfEra, 4) - __whole(yearOfEra, 100) + dayOfYear + day - 1 - 719468;
}

function __calendarOf(seconds: long): tm {
    let days = __whole(seconds, 86400);
    let rest: long = seconds % 86400;
    if (rest < 0) {
        rest += 86400;
        days--;
    }

    const shifted: long = days + 719468;
    const era = __whole(shifted >= 0 ? shifted : shifted - 146096, 146097);
    const dayOfEra: long = shifted - era * 146097;
    const yearOfEra = __whole(dayOfEra - __whole(dayOfEra, 1460) + __whole(dayOfEra, 36524) - __whole(dayOfEra, 146096), 365);
    const dayOfYear: long = dayOfEra - (365 * yearOfEra + __whole(yearOfEra, 4) - __whole(yearOfEra, 100));
    const fromMarch = __whole(5 * dayOfYear + 2, 153);
    const day: long = dayOfYear - __whole(153 * fromMarch + 2, 5) + 1;
    const month: long = fromMarch < 10 ? fromMarch + 2 : fromMarch - 10;
    const year: long = yearOfEra + era * 400 + (month < 2 ? 1 : 0);
    let weekday: long = (days + 4) % 7;
    if (weekday < 0) {
        weekday += 7;
    }

    return [<i32>(rest % 60), <i32>(__whole(rest, 60) % 60), <i32>__whole(rest, 3600), <i32>day, <i32>month, <i32>(year - 1900),
        <i32>weekday, <i32>(days - __daysBefore(year, 0, 1)), 0];
}

@nodrops declare function parse_date(text: string): long;
// Date.parse: outside the range of dates for a text that is none
@dllname("timeOfText")
export function timeOfText(text: string): long {
    return parse_date(text);
}

@dllname("makegmtime")
export function makegmtime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64 {
    const days: long = __daysBefore(<long>year + 1900, month, day);
    const sec: long = ((days * 24 + hour) * 60 + minutes) * 60 + seconds;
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
        // before 1970: in the standard time of today
        return makegmtime(year, month, day, hour, minutes, seconds, milliseconds) + <long>gettimezone() * 1000;
    }

    return sec * 1000 + milliseconds; // return ms
}

@dllname("gmtime_tm")
export function gmtime_tm(time: long): tm {
    return __calendarOf(__secondsOf(time));
}

@nodrops declare function _localtime64_s(tm: Reference<tm>, time: Reference<time_t>) : errno_t;
@dllname("localtime_tm")
export function localtime_tm(time: long): tm {
    let tmDest: tm = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let timeInSec: long = __secondsOf(time);
    if (timeInSec < 0) {
        // before 1970: in the standard time of today
        return __calendarOf(timeInSec - gettimezone());
    }

    const error = _localtime64_s(Ref(tmDest), Ref(timeInSec));
    return tmDest; // return ms
}

// (the Windows API is __stdcall: `_Sleep@4` in 32-bit x86, where `_Sleep` is not found and the DLL did not link)
@nodrops @stdcall declare function Sleep(ms: u32): void;
@dllname("sleep_ms")
export function sleep_ms(ms: i32): void {
    Sleep(<u32>ms);
}

@nodrops declare function _get_timezone(time: Reference<i32>): int;
@dllname("gettimezone")
export function gettimezone(): i32 {
    let time = 0;
    const error = _get_timezone(Ref(time));
    return time;
}

// errno_t, not a string: declared `string`, a nonzero error would be copied as one
@nodrops declare function _ctime64_s(buffer: Ref<char>, numberOfElements: index, time: Reference<time_t>): int;
@dllname("timestamp_to_string")
export function timestamp_to_string(maxsize: index, time: long): string {
    let timeInSec: time_t = __secondsOf(time);
    if (timeInSec < 0) {
        return time_to_string(maxsize, time, false);
    }

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const error = _ctime64_s(s, maxsize, Ref(timeInSec));
    return <string><Opaque>s;
}

// errno_t
@nodrops declare function asctime_s(buffer: Ref<char>, numberOfElements: index, time: Reference<tm>): int;
@dllname("time_to_string")
export function time_to_string(maxsize: index, time: long, isUtc: boolean): string {
    let tm = isUtc ? gmtime_tm(time) : localtime_tm(time);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const error = asctime_s(s, maxsize, Ref(tm));
    return <string><Opaque>s;
}

@nodrops declare function strftime(out: Ref<char>, maxsize: index, format: string, tm: Reference<tm>): index;
@dllname("time_format")
export function time_format(maxsize: index, format: string, time: long, isUtc: boolean): string {
    let tm = isUtc ? gmtime_tm(time) : localtime_tm(time);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const len = strftime(s, maxsize, format, Ref(tm));
    return <string><Opaque>s;
}

@nodrops declare function _strftime_l(out: Ref<char>, maxsize: index, format: string, tm: Reference<tm>, locale: Opaque): index;
@dllname("time_format_locale")
export function time_format_locale(maxsize: index, format: string, time: long, locale: string, isUtc: boolean): string {
    let tm = isUtc ? gmtime_tm(time) : localtime_tm(time);

    // (its names in UTF-8: `décembre` came in the code page of the system)
    const locale_t = _create_locale(LC_TIME, locale == "" ? ".UTF-8" : locale + ".UTF-8");

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const len = _strftime_l(s, maxsize, format, Ref(tm), locale_t);

    _free_locale(locale_t);

    return <string><Opaque>s;
}

// an Error's stack (core/core.os.d.ts): the wrappers capture the return addresses and name them (wrappers/os.cpp)
@nodrops declare function tslang_stack_capture(pcs: Opaque, max: int): int;
@nodrops declare function tslang_stack_text(pcs: Opaque, count: int): int;

// performance.now() (core/core.os.d.ts): the steady clock of the wrappers (wrappers/datetime.cpp)
@nodrops declare function tslang_monotonic_ms(): number;

@dllname("monotonicMilliseconds")
export function monotonicMilliseconds(): number
{
    return tslang_monotonic_ms();
}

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
