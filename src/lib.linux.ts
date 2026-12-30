/// <reference path="types/lib.types.d.ts" />

const LC_TIME_MASK = 1 << 2; // linux ubuntu value
type errno_t = i32;
type time_t = long; 

// locale
// C's results are declared (setlocale's char *, snprintf's int) though nothing reads them: wasm-ld makes a call
// whose signature is not the definition's a trap, and this layer is Emscripten's too (GitHub #1144)
@nodrops declare function setlocale (category: int, locale: string): Opaque;
@nodrops declare function newlocale (category: int, locale: string, base: Opaque | null): Opaque;
@nodrops declare function uselocale (locale: Opaque): Opaque;
@nodrops declare function freelocale (locale: Opaque): void;
// LC_TIME

@varargs
@nodrops declare function snprintf(out: Ref<char>, n: index, format: string): int;

// The functions below are used by the names core/core.os.d.ts declares: @dllname keeps them, where an exported name
// otherwise carries its module (TypeScriptCompiler #1577).
@dllname("convertNumber")
export function convertNumber(bufferSize: int, format: string, value: number): string
{
    //return convertf(bufferSize, format, value);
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
    //return convertf(bufferSize, format, value);
    let buffer : char[] = [];
    buffer.length = bufferSize;
    const s: Ref<char> = Ref(buffer[0]);
    snprintf(s, bufferSize, format, <i32>value);
    return <string><Opaque>s;
}


// Date & Time
@nodrops declare function tzset();
@dllname("init_time")
export function init_time() {
    tzset();
}

type timeval = [tv_sec: i64, tv_usec: i32];
@nodrops declare function timespec_get(tv: Reference<timeval>, base: int): int;

const TIME_UTC = 1;
@dllname("getMilliseconds")
export function getMilliseconds(): i64 {
    let timestamp: timeval = [0, 0];
    const retBase = timespec_get(Ref(timestamp), TIME_UTC);
    return timestamp.tv_sec * 1000 + timestamp.tv_usec / 1000000;
}

// What the library hands out: the nine fields core.os.d.ts declares (and lib.win32.ts's tm has).
type tm = [tm_sec: i32, tm_min: i32, tm_hour: i32, tm_mday: i32, tm_mon: i32, tm_year: i32, tm_wday: i32, tm_yday: i32, tm_isdst: i32];

// struct tm as glibc and Bionic lay it out: tm_gmtoff (a C long) and tm_zone (a const char *) follow
// the nine ints. Both are pointer-sized on every Linux and Android ABI, as index is (tm_zone is only
// ever handed back to strftime): 56 bytes on a 64-bit target, 44 on a 32-bit one. gmtime_r, localtime_r, mktime and timegm write the whole
// struct, and strftime's %z and %Z read the last two, so every C call takes this one.
type c_tm = [tm_sec: i32, tm_min: i32, tm_hour: i32, tm_mday: i32, tm_mon: i32, tm_year: i32, tm_wday: i32, tm_yday: i32, tm_isdst: i32, tm_gmtoff: index, tm_zone: index];

@nodrops declare function timegm(tv: Reference<c_tm>): long;
@nodrops declare function parse_date(text: string): long;
// Date.parse: outside the range of dates for a text that is none
@dllname("timeOfText")
export function timeOfText(text: string): long {
    return parse_date(text);
}

@dllname("makegmtime")
export function makegmtime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64 {
    let tm1: c_tm = [seconds, minutes, hour, day, month, year, 0, 0, 0, 0, 0];
    // (-1 is the last second of 1969: no calendar is an error here)
    const sec = timegm(Ref(tm1));
    return sec * 1000 + milliseconds; // return ms
}

@nodrops declare function mktime(tv: Reference<c_tm>): long;
@dllname("maketime")
export function maketime(year: i32, month: i32, day: i32, hour: i32, minutes: i32, seconds: i32, milliseconds: i32): i64 {
    // tm_isdst -1: a local time is in daylight saving time or not as the date says (0 would read
    // a summer date as standard time, an hour off)
    let tm1: c_tm = [seconds, minutes, hour, day, month, year, -1, 0, -1, 0, 0];
    const sec = mktime(Ref(tm1));
    // (-1 is the last second of 1969 too: it is an error where the day of the week was not written)
    if (sec == -1 && tm1.tm_wday == -1)
    {
        // error
        return sec;
    }

    return sec * 1000 + milliseconds; // return ms
}

@nodrops declare function gmtime_r(time: Reference<time_t>, tm: Reference<c_tm>) : Reference<c_tm>;
@nodrops declare function localtime_r(time: Reference<time_t>, tm: Reference<c_tm>) : Reference<c_tm>;
// the whole seconds of a time in ms: those before it, for one before 1970 too
function __secondsOf(time: long): long {
    const seconds: long = time / 1000;
    return seconds * 1000 > time ? seconds - 1 : seconds;
}

function c_time(time: long, isUtc: boolean): c_tm {
    let tmDest: c_tm = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    let timeInSec: time_t = __secondsOf(time);
    if (isUtc) {
        gmtime_r(Ref(timeInSec), Ref(tmDest));
    } else {
        localtime_r(Ref(timeInSec), Ref(tmDest));
    }

    return tmDest;
}

function to_tm(t: c_tm): tm {
    return [t.tm_sec, t.tm_min, t.tm_hour, t.tm_mday, t.tm_mon, t.tm_year, t.tm_wday, t.tm_yday, t.tm_isdst];
}

// Not named gmtime / localtime: under the JIT the library is a shared object, and its calls to an
// exported name go to the first definition loaded - libc's gmtime(const time_t *), already there.
@dllname("gmtime_tm")
export function gmtime_tm(time: long): tm {
    return to_tm(c_time(time, true));
}

@dllname("localtime_tm")
export function localtime_tm(time: long): tm {
    return to_tm(c_time(time, false));
}

@nodrops declare function usleep(usec: u32): int;
@dllname("sleep_ms")
export function sleep_ms(ms: i32): void {
    // (in parts: usleep may refuse a second or more)
    let left = ms;
    while (left > 0) {
        const part = left > 500 ? 500 : left;
        usleep(<u32>part * 1000);
        left -= part;
    }
}

declare const timezone: int;
@dllname("gettimezone")
export function gettimezone(): i32 {
    return timezone;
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

@nodrops declare function asctime_r(time: Reference<c_tm>, buffer: Ref<char>): Opaque;
@dllname("time_to_string")
export function time_to_string(maxsize: index, time: long, isUtc: boolean): string {
    let tm = c_time(time, isUtc);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const result = asctime_r(Ref(tm), s);
    return <string><Opaque>s;
}

@nodrops declare function strftime(out: Ref<char>, maxsize: index, format: string, tm: Reference<c_tm>): index;
@dllname("time_format")
export function time_format(maxsize: index, format: string, time: long, isUtc: boolean): string {
    let tm = c_time(time, isUtc);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    const len = strftime(s, maxsize, format, Ref(tm));
    return <string><Opaque>s;
}

@nodrops declare function strftime_l(out: Ref<char>, maxsize: index, format: string, tm: Reference<c_tm>, locale: Opaque): index;
@dllname("time_format_locale")
export function time_format_locale(maxsize: index, format: string, time: long, locale: string, isUtc: boolean): string {
    let tm = c_time(time, isUtc);

    setlocale(LC_TIME_MASK, locale);
    //const locale_t = newlocale(LC_TIME_MASK, locale, null);

    let buffer : char[] = [];
    buffer.length = maxsize;
    const s: Ref<char> = Ref(buffer[0]);
    //const len = strftime_l(s, maxsize, format, Ref(tm), locale_t);
    const len = strftime(s, maxsize, format, Ref(tm));

    setlocale(LC_TIME_MASK, "");
    //freelocale(locale_t);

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
