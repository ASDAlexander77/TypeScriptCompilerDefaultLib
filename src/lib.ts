/// <reference path="types/lib.types.d.ts" />
/// <reference path="native/lib.native.d.ts" />
/// <reference path="core/core.os.d.ts" />
/// <reference path="core/core.ts" />
/// <reference path="generics/lib.generics.ts" />

// With no radix (or 0), a text starting "0x" or "0X" after white space and a sign is read in base 16, any other in base
// 10, as JavaScript does: `parseInt("0x1f")` is 31 (TypeScriptCompiler#1801)
//
// In base 10 up to nine digits are read here (#211): they fit an int whatever they are, and strtol, which takes the
// locale on each call, cost more than twice the reading. More digits are strtol's, which gives the largest int for a
// number past it.
export function parseInt(val: string, radix = 0) {
    if ((radix == 0 || radix == 10) && val != null) {
        const length = val.length;
        let p = 0;
        while (p < length) {
            const space = val.charCodeAt(p);
            if (space != 32 && (space < 9 || space > 13)) {
                break;
            }

            p++;
        }

        const sign = p < length ? val.charCodeAt(p) : 0;
        if (sign == 43 /* + */ || sign == 45 /* - */) {
            p++;
        }

        if (radix == 0) {
            const zero = p < length ? val.charCodeAt(p) : 0;
            const x = p + 1 < length ? val.charCodeAt(p + 1) : 0;
            radix = zero == 48 /* 0 */ && (x == 120 /* x */ || x == 88 /* X */) ? 16 : 10;
        }

        if (radix == 10) {
            let value: int = 0;
            let k = p;
            while (k < length) {
                // (the byte itself: charCodeAt gives a number, and NaN past the end)
                const code: int = val[k];
                const digit = code - 48;
                if (digit < 0 || digit > 9) {
                    break;
                }

                if (k - p == 9) {
                    return strtol(val, null, 10);
                }

                value = value * 10 + digit;
                k++;
            }

            return sign == 45 ? -value : value;
        }
    }

    // a radix outside 2 to 36 reads no number (JavaScript's NaN; an int has none, so 0): strtol was given it, an invalid
    // parameter that ended the program (`["10", "10"].map(parseInt)`, radix 1, TypeScriptCompiler#1827)
    if (radix < 0 || radix == 1 || radix > 36) {
        return 0;
    }

    return strtol(val, null, radix == 0 ? 10 : radix);
}

// The number at the start of the text, after white space, as JavaScript reads it: NaN where there is none
// (`parseFloat("abc")`; strtod gave 0), "Infinity" spelled so only, and no hexadecimal ("0x10" is 0, strtod
// read 16)
//
// A number of up to 15 digits with no exponent ("42", "-3.25", "0.001") is read here (#211): its digits as a whole
// number, divided by the power of ten of those after the point. Both are below 2^53, each exactly a double, so the
// one division rounds as strtod does and gives the same number, in a quarter of the time. Any other is strtod's.
export function parseFloat(val: string): number {
    if (val == null) {
        return Number.NaN;
    }

    let p = 0;
    while (p < val.length) {
        const space = val.charCodeAt(p);
        if (space != 32 && (space < 9 || space > 13)) {
            break;
        }

        p++;
    }

    const sign = p < val.length ? val.charCodeAt(p) : 0;
    const q = sign == 43 /* + */ || sign == 45 /* - */ ? p + 1 : p;
    const c = q < val.length ? val.charCodeAt(q) : 0;
    const d = q + 1 < val.length ? val.charCodeAt(q + 1) : 0;
    if (c == 73 /* I */) {
        if (val.substring(q, q + 8) != "Infinity") {
            return Number.NaN;
        }

        return sign == 45 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
    }

    const startsDigit = c >= 48 && c <= 57;
    if (!startsDigit && !(c == 46 /* . */ && d >= 48 && d <= 57)) {
        return Number.NaN;
    }

    if (c == 48 && (d == 120 /* x */ || d == 88 /* X */)) {
        return sign == 45 ? -0.0 : 0.0;
    }

    // (whole numbers of 64 bits: with more than 15 digits they may have wrapped, and are not used)
    const length = val.length;
    let digits: long = 0;
    let scale: long = 1;
    let count = 0;
    let afterPoint = false;
    let k = q;
    let ch: int = 0;
    while (k < length) {
        ch = <int>val[k];
        if (ch >= 48 && ch <= 57) {
            digits = digits * 10 + (ch - 48);
            if (afterPoint) {
                scale = scale * 10;
            }

            count++;
        } else if (ch == 46 /* . */ && !afterPoint) {
            afterPoint = true;
        } else {
            break;
        }

        k++;
    }

    if (count <= 15 && (k >= length || (ch != 101 /* e */ && ch != 69 /* E */))) {
        const value = <number>digits / <number>scale;
        return sign == 45 ? -value : value;
    }

    return strtod(val, null);
}

export function isNaN(val: number): boolean {
    return val != val;
}

export function isFinite(val: number): boolean {
    return !isNaN(val) && val != Number.POSITIVE_INFINITY && val != Number.NEGATIVE_INFINITY;
}

// the parts one after another, made once at the length of them all
function textOfParts(parts: string[]): string {
    let count = 0;
    for (const item of parts)
        count += item.length;
    const newString = "".resize(count);
    let index = 0;
    for (const item of parts) {
        boundedCopy(Ref(newString[index]), sizeof<char>() * (count - index), Ref(item[0]), sizeof<char>() * item.length);
        index += item.length;
    }

    return newString;
}

// the text from `start` up to `end`, both within it and in order
function pieceOf(text: string, start: int, end: int): string {
    const count = end - start;
    if (count == 0) return "";
    const newString = "".resize(count);
    boundedCopy(Ref(newString[0]), sizeof<char>() * count, Ref(text[start]), sizeof<char>() * count);
    return newString;
}

// the characters the URI functions leave as they are, a bit for each ASCII code: the letters, the digits and `-_.!~*'()`;
// and `;/?:@&=+$,#`, which encodeURI leaves too and decodeURI does not make of %XX
const URI_PLAIN_LOW: u64 = 0x03FF678200000000;
const URI_PLAIN_HIGH: u64 = 0x47FFFFFE87FFFFFE;
const URI_RESERVED_LOW: u64 = 0xAC00985800000000;
const URI_RESERVED_HIGH: u64 = 0x0000000000000001;

// and those kept as they are, letters and digits among them, in: a name or value of a form's query, a piece of a URL's path, a URL's fragment, a URL's query
const URI_FORM_LOW: u64 = 0x03FF640000000000;
const URI_FORM_HIGH: u64 = 0x07FFFFFE87FFFFFE;
const URI_PATH_LOW: u64 = 0x2FFF7FF200000000;
const URI_PATH_HIGH: u64 = 0x57FFFFFEEFFFFFFF;
const URI_FRAGMENT_LOW: u64 = 0xAFFFFFFA00000000;
const URI_FRAGMENT_HIGH: u64 = 0x7FFFFFFEFFFFFFFF;
const URI_QUERY_LOW: u64 = 0xAFFFFF7200000000;
const URI_QUERY_HIGH: u64 = 0x7FFFFFFFFFFFFFFF;

function hasCode(low: u64, high: u64, code: int): boolean {
    return code < 64 ? ((low >> <u64>code) & 1) != 0 : code < 128 && ((high >> <u64>(code - 64)) & 1) != 0;
}

// the bytes of the text, which are its UTF-8, each as %XX but the characters whose bits are set (#235)
function uriEncode(text: string, low: u64, high: u64): string {
    const len: int = text.length;
    let escaped: int = 0;
    for (let i: int = 0; i < len; i++) {
        if (!hasCode(low, high, <int>text[i] & 255)) escaped++;
    }

    if (escaped == 0) return pieceOf(text, 0, len);

    const digits = "0123456789ABCDEF";
    const out = "".resize(len + escaped * 2);
    let at: int = 0;
    for (let i: int = 0; i < len; i++) {
        const code: int = <int>text[i] & 255;
        if (hasCode(low, high, code)) {
            out[at] = text[i];
            at++;
        } else {
            out[at] = '%';
            out[at + 1] = digits[code >> 4];
            out[at + 2] = digits[code & 15];
            at += 3;
        }
    }

    return out;
}

function hexDigit(text: string, at: int): int {
    const c = at < text.length ? text.charCodeAt(at) : 0;
    if (c >= 48 && c <= 57) return c - 48;
    if (c >= 65 && c <= 70) return c - 55;
    if (c >= 97 && c <= 102) return c - 87;
    return -1;
}

function escapedByte(text: string, at: int): int {
    const high = at < text.length && text[at] == '%' ? hexDigit(text, at + 1) : -1;
    const low = high < 0 ? -1 : hexDigit(text, at + 2);
    if (low < 0) throw new URIError("URI malformed");
    return high * 16 + low;
}

// each %XX as the byte it says, but one of a character whose bit is set, which stays as it is written. What is not %XX,
// and bytes that are no UTF-8, are a URIError
function uriDecode(text: string, low: u64, high: u64): string {
    const len: int = text.length;
    // (never longer than the text)
    const out = pieceOf(text, 0, len);
    let i: int = 0;
    while (i < len && text[i] != '%') i++;
    if (i == len) return out;

    let at: int = i;
    while (i < len) {
        if (text[i] != '%') {
            out[at] = text[i];
            at++;
            i++;
            continue;
        }

        // the first byte says how many the character has, and the least it may be written as
        const first = escapedByte(text, i);
        // (0: a string ends at its first zero byte)
        const count: int = first == 0 ? 0 : first < 0x80 ? 1 : first < 0xC2 ? 0 : first < 0xE0 ? 2 : first < 0xF0 ? 3 : first < 0xF5 ? 4 : 0;
        if (count == 0) throw new URIError("URI malformed");

        if (count == 1 && hasCode(low, high, first)) {
            out[at] = '%';
            out[at + 1] = text[i + 1];
            out[at + 2] = text[i + 2];
            at += 3;
            i += 3;
            continue;
        }

        out[at] = <char>first;
        for (let n: int = 1; n < count; n++) {
            const next = escapedByte(text, i + n * 3);
            const least = n > 1 ? 0x80 : first == 0xE0 ? 0xA0 : first == 0xF0 ? 0x90 : 0x80;
            const most = n > 1 ? 0xBF : first == 0xED ? 0x9F : first == 0xF4 ? 0x8F : 0xBF;
            if (next < least || next > most) throw new URIError("URI malformed");
            out[at + n] = <char>next;
        }

        at += count;
        i += count * 3;
    }

    return pieceOf(out, 0, at);
}

export function encodeURIComponent(text: string): string {
    return uriEncode(text, URI_PLAIN_LOW, URI_PLAIN_HIGH);
}

export function encodeURI(text: string): string {
    return uriEncode(text, URI_PLAIN_LOW | URI_RESERVED_LOW, URI_PLAIN_HIGH | URI_RESERVED_HIGH);
}

export function decodeURIComponent(text: string): string {
    return uriDecode(text, 0, 0);
}

export function decodeURI(text: string): string {
    return uriDecode(text, URI_RESERVED_LOW, URI_RESERVED_HIGH);
}

// btoa(data): base64 of the characters of the text, each a byte: one above U+00FF is an InvalidCharacterError, as in
// JavaScript. The text is UTF-8, so such a byte of 0x80 and more is two of it (TypeScriptCompiler#2219)
export function btoa(data: string): string {
    const digits = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const len: int = data.length;
    const out = "".resize(<int>((len + 2) / 3) * 4);
    let at: int = 0;
    let bits: int = 0;
    let count: int = 0;
    let i: int = 0;
    while (i < len) {
        let code: int = data.charCodeAt(i) & 255;
        i++;
        if (code >= 0x80) {
            if (code != 0xC2 && code != 0xC3 || i >= len) throw __invalidCharacter("Invalid character");
            code = ((code & 3) << 6) | (data.charCodeAt(i) & 63);
            i++;
        }

        bits = (bits << 8) | code;
        count++;
        if (count == 3) {
            out[at] = digits[bits >> 18];
            out[at + 1] = digits[(bits >> 12) & 63];
            out[at + 2] = digits[(bits >> 6) & 63];
            out[at + 3] = digits[bits & 63];
            at += 4;
            bits = 0;
            count = 0;
        }
    }

    if (count > 0) {
        bits = bits << (count == 1 ? 16 : 8);
        out[at] = digits[bits >> 18];
        out[at + 1] = digits[(bits >> 12) & 63];
        out[at + 2] = count == 2 ? digits[(bits >> 6) & 63] : '=';
        out[at + 3] = '=';
        at += 4;
    }

    return out.substring(0, at);
}

function __invalidCharacter(message: string): Error {
    const error = new Error(message);
    error.name = "InvalidCharacterError";
    return error;
}

// atob(data): the text whose characters are the bytes base64 `data` says; spaces in it are left out, the `=` at its end may be
// missing. (a string ends at its first zero byte: bytes after one are lost)
export function atob(data: string): string {
    const len: int = data.length;
    if (len == 0) return "";
    const out = "".resize(<int>(len / 4 + 1) * 6);
    let at: int = 0;
    let bits: int = 0;
    let count: int = 0;
    let digits: int = 0;
    let padding: int = 0;
    for (let i: int = 0; i < len; i++) {
        const c: int = data.charCodeAt(i) & 255;
        if (c == 32 || c == 9 || c == 10 || c == 12 || c == 13) continue;
        if (c == 61 /* = */) {
            padding++;
            continue;
        }

        const value: int = c >= 65 && c <= 90 ? c - 65 : c >= 97 && c <= 122 ? c - 71 : c >= 48 && c <= 57 ? c + 4 : c == 43 ? 62 : c == 47 ? 63 : -1;
        if (value < 0 || padding > 0) throw __invalidCharacter("The string to be decoded is not correctly encoded.");
        digits++;
        bits = (bits << 6) | value;
        count += 6;
        if (count >= 8) {
            count -= 8;
            const code: int = (bits >> count) & 255;
            bits = bits & ((1 << count) - 1);
            if (code >= 0x80) {
                out[at] = <char>(0xC0 | (code >> 6));
                out[at + 1] = <char>(0x80 | (code & 63));
                at += 2;
            } else {
                out[at] = <char>code;
                at++;
            }
        }
    }

    if (digits % 4 == 1 || (padding > 0 && (padding > 2 || (digits + padding) % 4 != 0))) {
        throw __invalidCharacter("The string to be decoded is not correctly encoded.");
    }

    return out.substring(0, at);
}

namespace __Boolean {
    export function toString(this: boolean) {
        return <string>this;
    }    
}

@final
export class Boolean {
    public constructor(private value: boolean) {
    }

    public toString() {
        return this.value.toString();
    }

    public valueOf() {
        return this.value;
    }
}

namespace __Number {

    // C's %f (`exponential`: %e) with `digits` after the point. Of two texts as near, JavaScript takes the larger,
    // `(2.5).toFixed(0)` is "3", and C the even one: such a value, whose text ends in a 5 one digit on, is written as the
    // next double.
    function rounded(value: number, digits: int, exponential: boolean): string {
        // -0 is written as 0: `(-0).toFixed(1)` is "0.0" (TypeScriptCompiler#1801)
        if (value == 0) value = 0;
        const kind = exponential ? "e" : "f";
        const size = digits + 80;
        // (a tie needs a value whose last binary digit is at most the `digits + 1`th after the point: for most the text
        // is made once, not looked for a tie in one 30 digits longer)
        const lastPlace = value * 2 ** (digits + 1);
        if (!exponential && lastPlace != Math.floor(lastPlace)) return convertNumber(size, `%.${digits}${kind}`, value);
        const exact = convertNumber(size, `%.${digits + 30}${kind}`, value);
        let end = exact.length;
        if (exponential) end = exact.indexOf("e");
        let tie = exact.substring(end - 30, end - 29) == "5";
        for (let i = end - 29; tie && i < end; i++) {
            if (exact.substring(i, i + 1) != "0") tie = false;
        }

        return convertNumber(size, `%.${digits}${kind}`, tie ? value * (1 + 2 ** (-52)) : value);
    }

    // "1.5e-04", as C writes it, is "1.5e-4" (TypeScriptCompiler#1689)
    function shortExponent(text: string): string {
        const start = text.indexOf("e") + 2;
        let digit = start;
        while (digit < text.length - 1 && text.substring(digit, digit + 1) == "0") digit++;
        return text.substring(0, start) + text.substring(digit);
    }

    // without `fractionDigits`, as many as the number has
    export function toExponential(this: number, fractionDigits = -1) {
        const value = this;
        if (!isFinite(value)) {
            return <string>value;
        }

        if (fractionDigits >= 0) {
            return shortExponent(rounded(value, fractionDigits, true));
        }

        let digits = 0;
        let text = rounded(value, 0, true);
        while (digits < 16 && parseFloat(text) != value) {
            digits++;
            text = rounded(value, digits, true);
        }

        return shortExponent(text);
    }

    export function toFixed(this: number, digits = 0) {
        const value = this;
        if (!isFinite(value) || value >= 1e21 || value <= -1e21) {
            return <string>value;
        }

        const text = fixedByIntegers(value, digits);
        return text.length > 0 ? text : rounded(value, digits, false);
    }

    // toFixed without the C library (#205): the value times 10 ** digits as an integer, rounded as JavaScript rounds - to
    // the nearer, and of two as near to the larger in magnitude - and its digits written from the end, the point put in.
    // For up to 15 digits and a product below 2 ** 53; "" for anything else, which `rounded` writes.
    function fixedByIntegers(value: number, digits: int): string {
        if (digits < 0 || digits > 15) return "";
        // -0 is written as 0: `(-0).toFixed(1)` is "0.0" (TypeScriptCompiler#1801)
        if (value == 0) value = 0;
        const negative = value < 0;
        const magnitude = negative ? -value : value;
        let scale = 1.0;
        for (let i = 0; i < digits; i++) scale *= 10;
        const product = magnitude * scale;
        if (!(product < 9007199254740992)) return "";

        // what the product lost in its rounding, exactly: magnitude * scale is product + rest (the two halves of each
        // factor multiply without error). A tie is one in the number itself, not in its rounded product:
        // `(1.45).toFixed(1)` is "1.4", 1.45 being a little under it, though 1.45 * 10 is 14.5 as a double
        const split = 134217729.0;
        const high1 = magnitude * split;
        const valueHigh = high1 - (high1 - magnitude);
        const valueLow = magnitude - valueHigh;
        const high2 = scale * split;
        const scaleHigh = high2 - (high2 - scale);
        const scaleLow = scale - scaleHigh;
        const rest = ((valueHigh * scaleHigh - product) + valueHigh * scaleLow + valueLow * scaleHigh) + valueLow * scaleLow;
        const whole = Math.floor(product);
        const overHalf = (product - whole) - 0.5;
        let n: u64 = <u64>whole;
        if (overHalf > 0 || (overHalf == 0 && rest >= 0)) n++;

        let count: int = 0;
        let left: u64 = n;
        do {
            count++;
            left = left / 10;
        } while (left > 0);

        // at least one digit before the point
        if (count < digits + 1) count = digits + 1;
        const size: int = (negative ? 1 : 0) + count + (digits > 0 ? 1 : 0);
        const out = "".resize(size);
        if (negative) out[0] = '-';
        let at: int = size;
        for (let i = 0; i < count; i++) {
            if (i == digits && digits > 0) {
                at--;
                out[at] = '.';
            }

            at--;
            out[at] = <char>(48 + <int>(n % 10));
            n = n / 10;
        }

        return out;
    }

    // `precision` digits in all: with an exponent where that is under -6 or the digits do not reach the point
    export function toPrecision(this: number, precision = 0) {
        const value = this;
        if (precision <= 0 || !isFinite(value)) {
            return <string>value;
        }

        const text = rounded(value, precision - 1, true);
        const exponent = <int>parseFloat(text.substring(text.indexOf("e") + 1));
        if (exponent < -6 || exponent >= precision) {
            return shortExponent(text);
        }

        return rounded(value, precision - 1 - exponent, false);
    }

    // In `radix` (2 to 36), as JavaScript writes it: `(255).toString(16)` is "ff" (it was C's "%a",
    // 0x1.fe00000000000p+7) and `(10.5).toString(2)` is "1010.1" (any radix but 16 was ignored).
    export function toString(this: number, radix = 10) {
        if (radix == 10) {
            return <string>this;
        }

        assert(radix >= 2 && radix <= 36, "toString() radix must be between 2 and 36");

        const value = this;
        if (!isFinite(value)) {
            return <string>value;
        }

        const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
        const negative = value < 0;
        const magnitude = negative ? -value : value;

        let whole = Math.floor(magnitude);
        let fraction = magnitude - whole;

        // a double's fraction ends in a power-of-two radix, each step exact (1074 binary digits at
        // most); in another radix it may not end, and is cut at 52 digits
        const limit: int = (radix & (radix - 1)) == 0 ? 1100 : 52;

        // A whole part below 2 ** 53, as nearly every one is: its digits by integer arithmetic, written from the end
        // into the text itself, which is made once (#205: each digit made two strings, a substring and a concatenation)
        if (whole < 9007199254740992) {
            const base: u64 = <u64>radix;
            let rest: u64 = <u64>whole;
            let count: int = 0;
            let left: u64 = rest;
            do {
                count++;
                left = left / base;
            } while (left > 0);

            const head: int = (negative ? 1 : 0) + count;
            const out = "".resize(fraction > 0 ? head + 1 + limit : head);
            if (negative) out[0] = '-';
            let at: int = head;
            do {
                at--;
                out[at] = digits[<int>(rest % base)];
                rest = rest / base;
            } while (rest > 0);

            if (fraction <= 0) {
                return out;
            }

            out[head] = '.';
            at = head + 1;
            for (let i = 0; i < limit && fraction > 0; i++) {
                fraction *= radix;
                const digit = <int>Math.floor(fraction);
                out[at] = digits[digit];
                at++;
                fraction -= digit;
            }

            return out.substring(0, at);
        }

        let integerPart = "";
        do {
            const digit = <int>(whole % radix);
            integerPart = digits.substring(digit, digit + 1) + integerPart;
            whole = Math.floor(whole / radix);
        } while (whole > 0);

        let fractionPart = "";
        for (let i = 0; i < limit && fraction > 0; i++) {
            fraction *= radix;
            const digit = <int>Math.floor(fraction);
            fractionPart += digits.substring(digit, digit + 1);
            fraction -= digit;
        }

        const sign = negative ? "-" : "";
        return fractionPart.length > 0 ? sign + integerPart + "." + fractionPart : sign + integerPart;
    }

    // The sign en-US writes a currency by, before the number; one without its own is its code and a no-break space
    function __currencySign(code: string): string {
        switch (code) {
            case "USD": return "$";
            case "EUR": return "€";
            case "GBP": return "£";
            case "JPY": return "¥";
            case "INR": return "₹";
            case "CNY": return "CN¥";
            case "KRW": return "₩";
            case "VND": return "₫";
            case "ILS": return "₪";
            case "CAD": return "CA$";
            case "AUD": return "A$";
            case "NZD": return "NZ$";
            case "HKD": return "HK$";
            case "TWD": return "NT$";
            case "MXN": return "MX$";
            case "BRL": return "R$";
        }

        return code + "\u00A0";
    }

    // As en-US writes it, whatever locale is asked (there is no locale data): groups of three digits by ",", at most
    // 3 fraction digits, `(1234567.891).toLocaleString()` is "1,234,567.891" (TypeScriptCompiler#1831). The options
    // useGrouping, minimumFractionDigits and maximumFractionDigits are applied; style "percent" multiplies by 100.
    export function toLocaleString(this: number, locales?: string | string[], options?: ToLocaleStringOptions) {
        let value: number = this;
        let prefix = "";
        let suffix = "";
        let grouping = true;
        let minimum = 0;
        let maximum = 3;
        if (options) {
            if (options.style == "percent") {
                value = value * 100;
                suffix = "%";
                maximum = 0;
            } else if (options.style == "currency" && options.currency !== undefined) {
                // (TypeScriptCompiler#1975)
                const code = (<string>options.currency).toUpperCase();
                prefix = __currencySign(code);
                minimum = code == "JPY" || code == "KRW" || code == "VND" ? 0 : 2;
                maximum = minimum;
            }

            if (options.useGrouping === false) grouping = false;
            if (options.minimumFractionDigits !== undefined) minimum = <number>options.minimumFractionDigits;
            if (options.maximumFractionDigits !== undefined) maximum = <number>options.maximumFractionDigits;
            if (maximum < minimum) {
                // (one given below the style's own other one brings it along: a currency with `maximumFractionDigits: 0`)
                if (options.minimumFractionDigits === undefined) minimum = maximum;
                else maximum = minimum;
            }
        }

        if (value != value) return "NaN";
        if (value == Number.POSITIVE_INFINITY) return prefix + "∞" + suffix;
        if (value == Number.NEGATIVE_INFINITY) return "-" + prefix + "∞" + suffix;
        const negative = value < 0 || (value == 0 && 1 / value < 0);
        const fixed = (negative ? -value : value).toFixed(maximum);
        const point = fixed.indexOf(".");
        const integerPart = point < 0 ? fixed : fixed.substring(0, point);
        let fractionPart = point < 0 ? "" : fixed.substring(point + 1);
        while (fractionPart.length > minimum && fractionPart.endsWith("0")) {
            fractionPart = fractionPart.substring(0, fractionPart.length - 1);
        }

        let grouped = "";
        if (grouping) {
            for (let i = 0; i < integerPart.length; i++) {
                if (i > 0 && (integerPart.length - i) % 3 == 0) grouped += ",";
                grouped += integerPart.substring(i, i + 1);
            }
        } else {
            grouped = integerPart;
        }

        return (negative ? "-" : "") + prefix + grouped + (fractionPart.length > 0 ? "." + fractionPart : "") + suffix;
    }
}

@final
export class Number {
    public static EPSILON = 2 ** (-52);

    public static MAX_SAFE_INTEGER = 2 ** 53 - 1;

    /** The largest number that can be represented in JavaScript. Equal to approximately 1.79E+308. */
    public static MAX_VALUE = 1.7976931348623157e+308;

    public static MIN_SAFE_INTEGER = -Number.MAX_SAFE_INTEGER;

    /** The closest number to zero that can be represented in JavaScript. Equal to approximately 5.00E-324. */
    // the smallest positive number, a subnormal one; not C's DBL_MIN, the smallest normal one (TypeScriptCompiler#1943)
    public static MIN_VALUE = 5e-324;

    /**
     * A value that is not a number.
     * In equality comparisons, NaN does not equal any value, including itself. To test whether a value is equivalent to NaN, use the isNaN function.
     */
    public static NaN = 0.0 / 0.0;

    /**
     * A value that is less than the largest negative number that can be represented in JavaScript.
     * JavaScript displays NEGATIVE_INFINITY values as -infinity.
     */
    public static NEGATIVE_INFINITY = -1.0 / 0.0;

    /**
     * A value greater than the largest number that can be represented in JavaScript.
     * JavaScript displays POSITIVE_INFINITY values as infinity.
     */
    public static POSITIVE_INFINITY = 1.0 / 0.0;

    public constructor(private value: number) {
    }

    public static isFinite(value: number): boolean {
        return isFinite(value);
    }

    public static isInteger(value: number): boolean {
        // (not by a cast to i64: a number past 2^63 is whole too)
        return isFinite(value) && value == Math.floor(value);
    }

    public static isNaN(value: number): boolean {
        return isNaN(value);
    }

    public static parseInt(value: string, radix: number = 0): number {
        return parseInt(value, radix);
    }

    public static parseFloat(value: string) {
        return parseFloat(value);
    }

    public static isSafeInteger(value: number) {
        return Number.isInteger(value) && value >= Number.MIN_SAFE_INTEGER && value <= Number.MAX_SAFE_INTEGER;
    }

    public toExponential(fractionDigits = -1) {
        return this.value.toExponential(fractionDigits);
    }

    public toFixed(digits = 0) {
        return this.value.toFixed(digits);
    }

    public toPrecision(precision = 0) {
        return this.value.toPrecision(precision);
    }

    public toString(radix = 10) {
        return this.value.toString(radix);
    }

    public toLocaleString(locales?: string | string[], options?: ToLocaleStringOptions) {
        return this.value.toLocaleString(locales, options);
    }

    public valueOf() {
        return this.value;
    }
}

namespace __BigInt {
    
    export function toLocaleString(this: bigint, locale = "") {
        // (in groups of three digits, as a number's; it was C's "%a" of its bits)
        const digits = <string>this;
        const first = digits.startsWith("-") ? 1 : 0;
        let result = "";
        for (let i = 0; i < digits.length; i++) {
            if (i > first && (digits.length - i) % 3 == 0) result += ",";
            result += digits.substring(i, i + 1);
        }

        return result;
    }  

    // in `radix` (2 to 36), as a number's (TypeScriptCompiler#2163)
    export function toString(this: bigint, radix = 10) {
        if (radix == 10) {
            return <string>this;
        }

        if (radix < 2 || radix > 36) {
            throw new RangeError("toString() radix must be between 2 and 36");
        }

        const digits = "0123456789abcdefghijklmnopqrstuvwxyz";
        const base = <bigint>radix;
        const negative = this < 0n;
        // (each digit is taken off the value as it is: the lowest bigint has no positive one)
        let rest: bigint = this;
        let result = "";
        do {
            const left = <int>(rest % base);
            const digit = left < 0 ? -left : left;
            result = digits.substring(digit, digit + 1) + result;
            rest = rest / base;
        } while (rest != 0n);

        return negative ? "-" + result : result;
    }
}

@final
export class BigInt {
    public constructor(private value: bigint) {
    }

    public toLocaleString(locale = "") {
        return this.value.toLocaleString(locale);
    }

    public toString(radix = 10) {
        return this.value.toString(radix);
    }

    public valueOf() {
        return this.value;
    }    

    // the lowest `bits` bits of a bigint, read as a signed number and as an unsigned one (TypeScriptCompiler#2149)
    public static asIntN(bits: number, value: bigint): bigint {
        if (bits <= 0) return 0n;
        if (bits >= 64) return value;
        const span = 1n << BigInt(bits);
        const low = value & (span - 1n);
        return low >= span >> 1n ? low - span : low;
    }

    // (a bigint has 64 bits: a negative one of 64 bits and more is a number it cannot hold, and stays as it is)
    public static asUintN(bits: number, value: bigint): bigint {
        if (bits <= 0) return 0n;
        if (bits >= 64) return value;
        return value & ((1n << BigInt(bits)) - 1n);
    }
}

// A Date's time is whole milliseconds; one outside the range of JavaScript's dates is an invalid date, whose number is NaN
// (TypeScriptCompiler#1748)
function __isInvalidTime(time: time_t): boolean {
    return time < -8640000000000000 || time > 8640000000000000;
}

// What Date.toLocaleDateString, toLocaleTimeString and toLocaleString take of Intl.DateTimeFormat's options
type __DateFormat = { weekday?: string, year?: string, month?: string, day?: string, hour?: string, minute?: string, second?: string, hour12?: boolean, timeZone?: string, dateStyle?: string, timeStyle?: string };

function __twoDigits(n: number): string {
    return n < 10 ? "0" + n : "" + n;
}

// The locale a date is formatted for when none is given: the system's, by how it writes a date (the 22nd of November 2003)
function __localeOfSystem(): string {
    const text = time_format_locale(100, "%x", 1069502400000, "", true);
    if (text.indexOf("2003") == 0) return "sv-SE";
    if (text.indexOf("22") == 0) return text.indexOf(".") > 0 ? "de-DE" : text.indexOf("-") > 0 ? "nl-NL" : "en-GB";
    return "en-US";
}

// A date's or a time's text for a locale, as Intl.DateTimeFormat's (TypeScriptCompiler#2152): `needs` is 1 for a date, 2 for a
// time, 3 for both, where the options name no part. The orders and signs of the locales below are known, of another the
// common ones; the names of months and days are English for `en`, else the system's for the locale.
function __dateToLocale(time: time_t, locale: string, options: __DateFormat | undefined, needs: int): string {
    const name = locale == undefined || locale == "" ? __localeOfSystem() : locale;
    const lang = name.substring(0, 2);
    const isUtc = options != undefined && options.timeZone == "UTC";
    const tm = isUtc ? gmtime_tm(time) : localtime_tm(time);
    const day: number = tm.tm_mday;
    const month: number = tm.tm_mon + 1;
    const year: number = tm.tm_year + 1900;

    let weekday = options == undefined ? undefined : options.weekday;
    let y = options == undefined ? undefined : options.year;
    let m = options == undefined ? undefined : options.month;
    let d = options == undefined ? undefined : options.day;
    let h = options == undefined ? undefined : options.hour;
    let min = options == undefined ? undefined : options.minute;
    let s = options == undefined ? undefined : options.second;
    const dateStyle = options == undefined ? undefined : options.dateStyle;
    const timeStyle = options == undefined ? undefined : options.timeStyle;
    const isUs = name == "en" || name == "en-US";
    const isEnglish = lang == "en";
    let padded = lang == "ru" || lang == "pt" || lang == "fr" || lang == "it" || lang == "sv" || name == "en-CA" || name == "en-GB" || name == "en-AU";

    if (dateStyle != undefined) {
        y = "numeric";
        d = "numeric";
        m = dateStyle == "short" ? "numeric" : dateStyle == "medium" ? "short" : "long";
        if (dateStyle == "full") weekday = "long";
        if (dateStyle == "short" && (isUs || lang == "de")) {
            y = "2-digit";
            if (lang == "de") padded = true;
        }
    }

    if (timeStyle != undefined) {
        h = "numeric";
        min = "2-digit";
        if (timeStyle != "short") s = "2-digit";
    }

    const anyDate = weekday != undefined || y != undefined || m != undefined || d != undefined;
    const anyTime = h != undefined || min != undefined || s != undefined;
    if (!anyDate && (needs == 1 || (needs == 3 && !anyTime))) {
        y = "numeric";
        m = "numeric";
        d = "numeric";
    }

    // (a time with no part named: its seconds too, in two digits where the clock has 24 hours)
    let wholeTime = false;
    if (!anyTime && (needs == 2 || (needs == 3 && !anyDate))) {
        h = "numeric";
        min = "2-digit";
        s = "2-digit";
        wholeTime = true;
    }

    let text = "";
    const named = m != undefined && (m == "long" || m == "short" || m == "narrow");
    const dayText = d == undefined ? "" : d == "2-digit" || (!named && padded && m != undefined) ? __twoDigits(day) : "" + day;
    const yearText = y == undefined ? "" : y == "2-digit" ? __twoDigits(year % 100) : "" + year;
    if (named) {
        let monthText = "";
        if (isEnglish) {
            const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
            monthText = months[<int>month - 1] + "";
            if (m == "short") monthText = month == 9 && name != "en-US" && name != "en" ? "Sept" : monthText.substring(0, 3);
            else if (m == "narrow") monthText = monthText.substring(0, 1);
        } else {
            monthText = time_format_locale(100, m == "long" ? "%B" : "%b", time, name, isUtc) + "";
            // (German and French write a point after a name cut short)
            if (m != "long" && (lang == "de" || lang == "fr") && monthText.indexOf(".") < 0 && monthText != time_format_locale(100, "%B", time, name, isUtc)) monthText += ".";
        }

        if (isUs) {
            text = monthText + (dayText != "" ? " " + dayText : "") + (yearText != "" ? (dayText != "" ? ", " : " ") + yearText : "");
        } else {
            const of = lang == "es" || lang == "pt" ? " de " : lang == "de" ? ". " : " ";
            text = (dayText != "" ? dayText + of : "") + monthText + (yearText != "" ? (of == " de " ? of : " ") + yearText : "");
        }
    } else {
        const monthText = m == undefined ? "" : m == "2-digit" || (padded && d != undefined) ? __twoDigits(month) : "" + month;
        const yearFirst = lang == "sv" || lang == "ja" || lang == "zh" || lang == "hu" || name == "en-CA";
        const sign = lang == "de" || lang == "ru" || lang == "pl" || lang == "cs" || lang == "fi" || lang == "nb" || lang == "da" || lang == "tr" ? "."
            : lang == "sv" || lang == "nl" || name == "en-CA" ? "-" : "/";
        const parts = yearFirst ? [yearText, monthText, dayText] : isUs ? [monthText, dayText, yearText] : [dayText, monthText, yearText];
        for (const part of parts) {
            if (part != "") text += (text != "" ? sign : "") + part;
        }

        if (sign == "." && yearText == "" && dayText != "" && monthText != "" && lang == "de") text += ".";
    }

    if (weekday != undefined) {
        let dayName = "";
        if (isEnglish) {
            const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
            dayName = days[tm.tm_wday] + "";
            if (weekday != "long") dayName = dayName.substring(0, weekday == "narrow" ? 1 : 3);
        } else {
            dayName = time_format_locale(100, weekday == "long" ? "%A" : "%a", time, name, isUtc) + "";
            if (weekday != "long" && (lang == "de" || lang == "fr") && dayName.indexOf(".") < 0) dayName += ".";
        }

        const noComma = lang == "fr" || lang == "it" || (name == "en-GB" && !named);
        text = dayName + (text != "" ? (noComma ? " " : ", ") + text : "");
    }

    if (h == undefined && min == undefined && s == undefined) return text;

    const given = options == undefined ? undefined : options.hour12;
    const twelve = given == undefined ? isUs || name == "en-CA" || name == "en-AU" : given;
    const hour: number = tm.tm_hour;
    let clock = "";
    if (h != undefined) {
        const shown = twelve ? (hour % 12 == 0 ? 12 : hour % 12) : hour;
        clock = h == "2-digit" || (!twelve && (wholeTime || timeStyle != undefined)) ? __twoDigits(shown) : "" + shown;
    }

    if (min != undefined) clock += (clock != "" ? ":" : "") + __twoDigits(tm.tm_min);
    if (s != undefined) clock += (clock != "" ? ":" : "") + __twoDigits(tm.tm_sec);
    if (twelve && h != undefined) {
        clock += name == "en-CA" ? (hour < 12 ? " a.m." : " p.m.") : isEnglish && !isUs ? (hour < 12 ? " am" : " pm") : hour < 12 ? " AM" : " PM";
    }

    if (text == "") return clock;
    const long = named && m == "long";
    const between = isEnglish && long ? " at " : lang == "de" && long ? " um " : lang == "fr" || lang == "sv" || lang == "ja" ? " " : ", ";
    return text + between + clock;
}

function __timeOf(time: number): time_t {
    if (time >= -8640000000000000 && time <= 8640000000000000) {
        return <time_t>time;
    }

    return -8640000000000001;
}

function __numberOfTime(time: time_t): number {
    if (__isInvalidTime(time)) {
        return NaN;
    }

    return <number>time;
}

// (before 1970 too: -1 is 999 ms of the second before)
function __millisecondsOf(time: time_t): i32 {
    const rest = <i32>(time % 1000);
    return rest < 0 ? rest + 1000 : rest;
}

// The calendar in UTC, by arithmetic: a getter took all of gmtime's fields for the one it gives (#247)
// (a `/` of two integers keeps its fraction: cut by the cast)
function __daysOf(time: time_t): long {
    const days = <long>(time / 86400000);
    return days * 86400000 > time ? days - 1 : days;
}

function __millisecondOfDay(time: time_t): i32 {
    return <i32>(time - __daysOf(time) * 86400000);
}

// the year, the month from 0 and the day of a time in UTC
function __utcDateOf(time: time_t): [year: i32, month: i32, day: i32] {
    // (no day of a Date is more than 2^27 from 1970; days from the 1st of March of the year -307200, a whole number of
    // 400 years: none is below zero)
    const days = <i32>__daysOf(time) + 719468 + 112202496;
    const era = <i32>(days / 146097);
    const dayOfEra = days - era * 146097;
    const yearOfEra = <i32>((dayOfEra - <i32>(dayOfEra / 1460) + <i32>(dayOfEra / 36524) - <i32>(dayOfEra / 146096)) / 365);
    const dayOfYear = dayOfEra - (365 * yearOfEra + <i32>(yearOfEra / 4) - <i32>(yearOfEra / 100));
    const fromMarch = <i32>((5 * dayOfYear + 2) / 153);
    const month = fromMarch < 10 ? fromMarch + 2 : fromMarch - 10;
    return [yearOfEra + era * 400 - 307200 + (month < 2 ? 1 : 0), month, dayOfYear - <i32>((153 * fromMarch + 2) / 5) + 1];
}

// A year as JavaScript writes it: four digits, or a sign and six (strftime ended the program, for a year before 0 or
// after 9999). `signed`: toISOString's; the other texts have four digits and no `+`
function __yearText(year: i32, signed: boolean): string {
    if (year < 0) return convertInteger(50, signed ? "-%06d" : "-%04d", -year);
    return convertInteger(50, year > 9999 && signed ? "+%06d" : "%04d", year);
}

function __isoTextOf(time: time_t): string {
    const [year, month, day] = __utcDateOf(time);
    const ms = __millisecondOfDay(time);
    return __yearText(year, true) + convertInteger(50, "-%02d", month + 1) + convertInteger(50, "-%02d", day)
        + convertInteger(50, "T%02d", <i32>(ms / 3600000)) + convertInteger(50, ":%02d", <i32>(ms / 60000) % 60)
        + convertInteger(50, ":%02d", <i32>(ms / 1000) % 60) + convertInteger(50, ".%03dZ", ms % 1000);
}

// a year given to Date's constructor or Date.UTC, from 1900: one of two digits is 19xx
function __yearFrom1900(year: i32): i32 {
    return year >= 0 && year <= 99 ? year : year - 1900;
}

@final
export class Date {
    private timestamp: time_t;
    // `text`: as Date.parse reads it (it was taken for a number, TypeScriptCompiler#1687)
    constructor (valueOrYear?: number | string | Date, monthIndex?: i32, day = 1, hours = 0, minutes = 0, seconds = 0, milliseconds = 0) {
        if (typeof valueOrYear == "string")
        {
            this.timestamp = __timeOf(Date.parse(valueOrYear));
        }
        else if (valueOrYear instanceof Date)
        {
            this.timestamp = valueOrYear.timestamp;
        }
        else if (typeof valueOrYear == "number")
        {
            if (monthIndex != undefined) {
                this.timestamp = maketime(__yearFrom1900(<i32>valueOrYear), monthIndex, day, hours, minutes, seconds, milliseconds); 
            } else {
                this.timestamp = __timeOf(valueOrYear);
            }
        }
        else
        {
            this.timestamp = getMilliseconds();
        }
    }

    static {
        init_time();
    }

    static now(): time_t {
        return getMilliseconds();
    }

    static parse(dateString: string): number {

        // (a text that is no date gives a time outside the range of dates; -1 is the last millisecond of 1969)
        return __numberOfTime(timeOfText(dateString));
    }    

    static UTC(year: i32, monthIndex = 0, day = 1, hours = 0, minutes = 0, seconds = 0, milliseconds = 0): time_t {
        return makegmtime(__yearFrom1900(year), monthIndex, day, hours, minutes, seconds, milliseconds);
    }

    getDate(): i32 {
        return localtime_tm(this.timestamp).tm_mday;
    }

    getDay(): i32 {
        return localtime_tm(this.timestamp).tm_wday;
    }    

    getFullYear(): i32 {
        return localtime_tm(this.timestamp).tm_year + 1900;
    }

    getHours(): i32 {
        return localtime_tm(this.timestamp).tm_hour;
    }    

    getMilliseconds(): i32 {
        return __millisecondsOf(this.timestamp);
    }

    getMinutes(): i32 {
        return localtime_tm(this.timestamp).tm_min;
    }     

    getMonth(): i32 {
        return localtime_tm(this.timestamp).tm_mon;
    }     

    getSeconds(): i32 {
        return localtime_tm(this.timestamp).tm_sec;
    }      

    getTime(): number {
        return __numberOfTime(this.timestamp);
    } 

    getTimezoneOffset(): i32 {
        return gettimezone();
    }
    
    getUTCDate(): i32 {
        return __utcDateOf(this.timestamp).day;
    }

    getUTCDay(): i32 {
        const weekday = <i32>((__daysOf(this.timestamp) + 4) % 7);
        return weekday < 0 ? weekday + 7 : weekday;
    }    

    getUTCFullYear(): i32 {
        return __utcDateOf(this.timestamp).year;
    }

    getUTCHours(): i32 {
        return <i32>(__millisecondOfDay(this.timestamp) / 3600000);
    }    

    getUTCMilliseconds(): i32 {
        return __millisecondsOf(this.timestamp);
    }

    getUTCMinutes(): i32 {
        return <i32>(__millisecondOfDay(this.timestamp) / 60000) % 60;
    }     

    getUTCMonth(): i32 {
        return __utcDateOf(this.timestamp).month;
    }     

    getUTCSeconds(): i32 {
        return <i32>(__millisecondOfDay(this.timestamp) / 1000) % 60;
    }      
    
    getYear(): i32 {
        return localtime_tm(this.timestamp).tm_year;
    }  

    // each setter gives the new time back, NaN for an invalid date, as JavaScript's (TypeScriptCompiler#1901)
    setDate(mday: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = localtime_tm(this.timestamp);
        this.timestamp = maketime(lt.tm_year, lt.tm_mon, mday, lt.tm_hour, lt.tm_min, lt.tm_sec, __millisecondsOf(this.timestamp)); 
        return this.getTime();
    }    

    setFullYear(year: i32, month?: i32, mday?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = localtime_tm(this.timestamp);
        this.timestamp = maketime(year - 1900, month == undefined ? lt.tm_mon : month, mday == undefined ? lt.tm_mday : mday, lt.tm_hour, lt.tm_min, lt.tm_sec, __millisecondsOf(this.timestamp)); 
        return this.getTime();
    }    

    setHours(hours: i32, minutes?: i32, seconds?: i32, ms?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = localtime_tm(this.timestamp);
        this.timestamp = maketime(lt.tm_year, lt.tm_mon, lt.tm_mday, hours, 
            minutes == undefined ? lt.tm_min : minutes, seconds == undefined ? lt.tm_sec : seconds, ms == undefined ? __millisecondsOf(this.timestamp) : ms); 
        return this.getTime();
    }        

    setMilliseconds(ms: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        this.timestamp += ms - __millisecondsOf(this.timestamp);
        return this.getTime();
    }

    setMinutes(minutes: i32, seconds?: i32, ms?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = localtime_tm(this.timestamp);
        this.timestamp = maketime(lt.tm_year, lt.tm_mon, lt.tm_mday, lt.tm_hour, minutes, 
            seconds == undefined ? lt.tm_sec : seconds, ms == undefined ? __millisecondsOf(this.timestamp) : ms); 
        return this.getTime();
    }        

    setMonth(month: i32, mday?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = localtime_tm(this.timestamp);
        this.timestamp = maketime(lt.tm_year, month, mday == undefined ? lt.tm_mday : mday, lt.tm_hour, lt.tm_min, lt.tm_sec, __millisecondsOf(this.timestamp)); 
        return this.getTime();
    }        

    setSeconds(seconds: i32, ms?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = localtime_tm(this.timestamp);
        this.timestamp = maketime(lt.tm_year, lt.tm_mon, lt.tm_mday, lt.tm_hour, lt.tm_min, seconds, 
            ms == undefined ? __millisecondsOf(this.timestamp) : ms); 
        return this.getTime();
    }        

    setTime(time: number): number {
        this.timestamp = __timeOf(time); 
        return this.getTime();
    }        

    setUTCDate(mday: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = gmtime_tm(this.timestamp);
        this.timestamp = makegmtime(lt.tm_year, lt.tm_mon, mday, lt.tm_hour, lt.tm_min, lt.tm_sec, __millisecondsOf(this.timestamp)); 
        return this.getTime();
    }    

    setUTCFullYear(year: i32, month?: i32, mday?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = gmtime_tm(this.timestamp);
        this.timestamp = makegmtime(year - 1900, month == undefined ? lt.tm_mon : month, mday == undefined ? lt.tm_mday : mday, lt.tm_hour, lt.tm_min, lt.tm_sec, __millisecondsOf(this.timestamp)); 
        return this.getTime();
    }    

    setUTCHours(hours: i32, minutes?: i32, seconds?: i32, ms?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = gmtime_tm(this.timestamp);
        this.timestamp = makegmtime(lt.tm_year, lt.tm_mon, lt.tm_mday, hours, 
            minutes == undefined ? lt.tm_min : minutes, seconds == undefined ? lt.tm_sec : seconds, ms == undefined ? __millisecondsOf(this.timestamp) : ms); 
        return this.getTime();
    }        

    setUTCMilliseconds(ms: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        this.timestamp += ms - __millisecondsOf(this.timestamp);
        return this.getTime();
    }

    setUTCMinutes(minutes: i32, seconds?: i32, ms?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = gmtime_tm(this.timestamp);
        this.timestamp = makegmtime(lt.tm_year, lt.tm_mon, lt.tm_mday, lt.tm_hour, minutes, 
            seconds == undefined ? lt.tm_sec : seconds, ms == undefined ? __millisecondsOf(this.timestamp) : ms); 
        return this.getTime();
    }        

    setUTCMonth(month: i32, mday?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = gmtime_tm(this.timestamp);
        this.timestamp = makegmtime(lt.tm_year, month, mday == undefined ? lt.tm_mday : mday, lt.tm_hour, lt.tm_min, lt.tm_sec, __millisecondsOf(this.timestamp)); 
        return this.getTime();
    }        

    setUTCSeconds(seconds: i32, ms?: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = gmtime_tm(this.timestamp);
        this.timestamp = makegmtime(lt.tm_year, lt.tm_mon, lt.tm_mday, lt.tm_hour, lt.tm_min, seconds, 
            ms == undefined ? __millisecondsOf(this.timestamp) : ms); 
        return this.getTime();
    }        

    setYear(year: i32): number {
        if (__isInvalidTime(this.timestamp)) {
            return NaN;
        }

        let lt = localtime_tm(this.timestamp);
        this.timestamp = maketime(year, lt.tm_mon, lt.tm_mday, lt.tm_hour, lt.tm_min, lt.tm_sec, __millisecondsOf(this.timestamp)); 
        return this.getTime();
    }      

    toDateString() {
        if (__isInvalidTime(this.timestamp)) {
            return "Invalid Date" + "";
        }

        return time_format(100, "%a %b %d ", this.timestamp, false) + __yearText(this.getFullYear(), false);
    }

    toISOString() {
        if (__isInvalidTime(this.timestamp)) {
            throw new RangeError("Invalid time value");
        }

        return __isoTextOf(this.timestamp);
    }

    toJSON() {
        if (__isInvalidTime(this.timestamp)) {
            return null!;
        }

        return __isoTextOf(this.timestamp);
    }

    toLocaleDateString(locale = "", options?: __DateFormat) {
        if (__isInvalidTime(this.timestamp)) {
            return "Invalid Date" + "";
        }

        return __dateToLocale(this.timestamp, locale, options, 1);
    }

    toLocaleString(locale = "", options?: __DateFormat) {
        if (__isInvalidTime(this.timestamp)) {
            return "Invalid Date" + "";
        }

        return __dateToLocale(this.timestamp, locale, options, 3);
    }

    toLocaleTimeString(locale = "", options?: __DateFormat) {
        if (__isInvalidTime(this.timestamp)) {
            return "Invalid Date" + "";
        }

        return __dateToLocale(this.timestamp, locale, options, 2);
    }

    toString() {
        if (__isInvalidTime(this.timestamp)) {
            return "Invalid Date" + "";
        }

        return this.toDateString() + " " + this.toTimeString();
    }

    toTimeString() {
        if (__isInvalidTime(this.timestamp)) {
            return "Invalid Date" + "";
        }

        // `12:30:45 GMT+0100`. The zone's name JavaScript adds in parentheses is left out: %Z gives a wrong one on Linux
        const behind = <int>this.getTimezoneOffset();
        const minutes = behind < 0 ? -behind : behind;
        const zone = convertInteger(50, "%02d", <int>(minutes / 60)) + convertInteger(50, "%02d", minutes % 60);
        return time_format(100, "%H:%M:%S GMT", this.timestamp, false) + (behind > 0 ? "-" : "+") + zone;
    }   

    toUTCString() {
        if (__isInvalidTime(this.timestamp)) {
            return "Invalid Date" + "";
        }

        return time_format(100, "%a, %d %b ", this.timestamp, true) + __yearText(__utcDateOf(this.timestamp).year, false)
            + time_format(100, " %H:%M:%S GMT", this.timestamp, true);
    }

    valueOf() {
        return __numberOfTime(this.timestamp);
    }

    [Symbol.toPrimitive](hint: string) : string | number {
        if (hint === "number") {
            return __numberOfTime(this.timestamp);
        }
        
        if (hint === "string") {
            return this.toString();
        }

        return this.toString();
    }
}

@final
export class MatchIndicesResults
{
    // where the match starts and ends in the text, and of each group both, -1 for one that took no part (MatchResults)
    private from: index = 0;

    private to: index = 0;

    private groupsAt: int[] = [];

    constructor(from: index, to: index, groupsAt: int[]) {
        this.from = from;
        this.to = to;
        this.groupsAt = groupsAt.slice();
    }

    [index: number]: [index, index];

    get(index: number) {
        const at = (<int>index - 1) * 2;
        const isGroup = at >= 0 && at < this.groupsAt.length && this.groupsAt[at] >= 0;
        const from: index = at < 0 ? this.from : isGroup ? <index>this.groupsAt[at] : this.to;
        const to: index = isGroup ? <index>this.groupsAt[at + 1] : this.to;
        const res: [index, index] = [from, to];
        return res;
    }

    get length(): index {
        return <index>(<int>this.groupsAt.length / 2) + 1;
    }
}

// The names of the groups of a pattern that have one, and their numbers. The names are read from the pattern, where the
// n-th group that captures is the n-th `(` that is no `(?` but a `(?<name>` (not in a class, nor escaped)
function namedGroupsOf(source: string, names: string[], numbers: int[]): void {
    const len: int = source.length;
    let count: int = 0;
    let inClass = false;
    for (let i: int = 0; i < len; i++) {
        const c = source[i];
        if (c == '\\') {
            i++;
            continue;
        }

        if (inClass) {
            inClass = c != ']';
            continue;
        }

        if (c == '[') {
            inClass = true;
            continue;
        }

        if (c != '(') continue;

        if (i + 1 >= len || source[i + 1] != '?') {
            count++;
            continue;
        }

        // (?<name> and not the looks behind, (?<= and (?<!
        if (i + 3 >= len || source[i + 2] != '<' || source[i + 3] == '=' || source[i + 3] == '!') continue;

        count++;
        const end = source.indexOf(">", i + 3);
        if (end < 0) break;
        names.push(source.substring(i + 3, end));
        numbers.push(count);
        i = end;
    }
}

// A replacement's `$<name>` as the number of the group of that name, `$0n` / `$nn` - what the regular expression library
// reads; a name the pattern has no group of is nothing, as JavaScript has it. Without named groups the text is kept
// as it is: `$<` is then itself (#1873)
function namedReplacementOf(source: string, replacement: string): string {
    if (replacement.indexOf("$<") < 0) return replacement;

    const names: string[] = [];
    const numbers: int[] = [];
    namedGroupsOf(source, names, numbers);
    if (names.length == 0) return replacement;

    const len: int = replacement.length;
    let result = "";
    let i: int = 0;
    while (i < len) {
        const c = replacement[i];
        if (c == '$' && i + 1 < len && replacement[i + 1] == '$') {
            result += "$$";
            i += 2;
            continue;
        }

        if (c == '$' && i + 1 < len && replacement[i + 1] == '<') {
            const end = replacement.indexOf(">", i + 2);
            if (end >= 0) {
                const at = names.indexOf(replacement.substring(i + 2, end));
                if (at >= 0) {
                    const n = numbers[at];
                    result += n < 10 ? "$0" + n : "$" + n;
                }

                i = end + 1;
                continue;
            }
        }

        result += c;
        i++;
    }

    return result;
}

@final
export class MatchResults
{
    // where the match starts and ends in the text
    private from: index = 0;

    private to: index = 0;

    // ...and each group of the pattern, one after another; -1 for one that took no part in the match
    private groupsAt: int[] = [];

    // `match`: what the search gave, read here and not kept: the next search writes over it (#254). `text`: the searched
    // text, what `input` gives. Under -mm=own a stored string is a copy, and a copy of the whole
    // text for every match made a loop of exec grow with the square of the text (#207): there the result holds `lent`,
    // the address of the text itself, and `text` is empty. The result reads what it matched out of the searched text
    // anyway, so it may not outlive it: exec says @borrows("s"), and the compiler refuses a result that would
    // (TypeScriptCompiler#2476).
    constructor(match: Opaque, private hasIndices = false, private lastIndex: index = 0, private source = "", private text = "",
        private lent: Opaque | null = null) {
        this.from = lastIndex + regexp_match_results_prefix_length(match);
        this.to = lastIndex + regexp_match_results_suffix_position(match);
        const size: int = <int>regexp_match_results_size(match);
        // (made in its size at once: grown by pushes, it was allocated more than once)
        if (size > 1) this.groupsAt.length = (size - 1) * 2;
        for (let i: int = 1; i < size; i++) {
            const matched = regexp_match_results_sub_match_matched(match, i);
            const from = matched ? <int>(lastIndex + regexp_match_results_sub_match_position(match, i)) : -1;
            this.groupsAt[i * 2 - 2] = from;
            this.groupsAt[i * 2 - 1] = matched ? from + <int>regexp_match_results_sub_match_length(match, i) : -1;
        }
    }

    [index: number]: string | undefined;

    // undefined for a group that took no part in the match, as in JavaScript (TypeScriptCompiler#2125)
    get(index: number): string | undefined {
        if (index == 0) return this.between(this.from, this.to);

        const at = (<int>index - 1) * 2;
        if (at < 0 || at >= this.groupsAt.length || this.groupsAt[at] < 0) return undefined;

        return this.between(<index>this.groupsAt[at], <index>this.groupsAt[at + 1]);
    }

    get length(): index {
        return <index>(<int>this.groupsAt.length / 2) + 1;
    }

    // where the match starts in the text
    get index(): number {
        return this.from;
    }

    // where the match starts, counted from where the search did
    get start(): index {
        return this.from - this.lastIndex;
    }

    get indices() {
        // TODO: finish it
        //if (!this.hasIndices)
        //    return undefined;
        // a new one each time: it holds no state of its own, and a cached one in a field could
        // only be lent out, never returned, under -mm=own
        return new MatchIndicesResults(this.from, this.to, this.groupsAt);
    }

    // the array it is in JavaScript (JSON.stringify): a group that took no part in the match is null
    toJSON(): (string | undefined)[] {
        const items: (string | undefined)[] = [];
        for (let i = 0; i < this.length; i++) items.push(this.get(i));
        return items;
    }

    // what the named groups of the pattern matched, by name; undefined when it has none. One that took no part in the match is
    // undefined, as by its number
    get groups(): { [key: string]: string | undefined } | undefined {
        const names: string[] = [];
        const numbers: int[] = [];
        namedGroupsOf(this.source, names, numbers);
        if (names.length == 0) return undefined;

        const result: { [key: string]: string | undefined } = {};
        for (let i = 0; i < names.length; i++) {
            result[names[i]] = this.get(numbers[i]);
        }

        return result;
    }

    // the text that was searched (a text of its own under -mm=own, made when it is asked for)
    get input(): string {
        if (__MEMORY_MODEL__ == "own") {
            const lent = this.lent;
            return lent == null ? "" : <string><Opaque>lent + "";
        }

        return this.text;
    }

    // (after the members lib.d.ts declares: a program calls those by their place in the class's table)
    // a part of the text searched
    private between(from: index, to: index): string {
        const len = to - from;
        const buffer = "".resize(len);
        if (__MEMORY_MODEL__ == "own") {
            memcpy(<Opaque>Ref(buffer[0]), <Opaque>Ref((<string><Opaque>this.lent)[from]), len);
        } else {
            memcpy(<Opaque>Ref(buffer[0]), <Opaque>Ref(this.text[from]), len);
        }

        return buffer;
    }
}

// What String.match and matchAll give: what was matched and what each group of it did, as an array of strings, with
// where it starts. The compiler makes a string[] of it where one is expected, and for an array's methods (`m.map(f)`).
// Of a global match, which gives every match, index is -1.
@final
export class RegExpMatchArray
{
    private items: (string | undefined)[] = [];

    constructor(public index: number, public input: string, private source = "") {
    }

    // what is matched, put in by match and matchAll
    add(item: string | undefined): void {
        this.items.push(item);
    }

    [index: number]: string | undefined;

    get(index: number): string | undefined {
        return index < this.items.length ? this.items[index] : undefined;
    }

    get length() {
        return this.items.length;
    }

    toString() {
        let text = "";
        for (let i = 0; i < this.items.length; i++) {
            if (i > 0) text += ",";
            text += this.items[i] ?? "";
        }

        return text;
    }

    // the array it is in JavaScript (JSON.stringify): a group that took no part in the match is null
    toJSON(): (string | undefined)[] {
        const items: (string | undefined)[] = [];
        for (let i = 0; i < this.length; i++) items.push(this.get(i));
        return items;
    }

    // what the named groups of the pattern matched, by name; undefined when it has none. One that took no part in the match is
    // undefined, as by its number
    get groups(): { [key: string]: string | undefined } | undefined {
        const names: string[] = [];
        const numbers: int[] = [];
        namedGroupsOf(this.source, names, numbers);
        if (names.length == 0) return undefined;

        const result: { [key: string]: string | undefined } = {};
        for (let i = 0; i < names.length; i++) {
            result[names[i]] = this.get(numbers[i]);
        }

        return result;
    }
}

// why regexp_check refused a pattern: its code (regex.cpp)
function regexpProblem(code: int): string {
    switch (code) {
        case 1: return "Invalid collating element";
        case 2: return "Invalid character class";
        case 3: return "Invalid escape";
        case 4: return "Invalid back reference";
        case 5: return "Unterminated character class";
        case 6: return "Unterminated group";
        case 7: return "Incomplete quantifier";
        case 8: return "Invalid quantifier range";
        case 9: return "Range out of order in character class";
        case 10: return "Pattern too large";
        case 11: return "Nothing to repeat";
        case 12: return "Invalid group";
        case 100: return "Invalid property name";
    }

    return "Invalid group";
}

@final
export class RegExp
{
    dotAll = false;
    global = false;
    hasIndices = false;
    ignoreCase = false;
    multiline = false;
    sticky = false;
    unicode = false;
    unicodeSets = false;

    lastIndex: index = 0;

    // the compiled program of the pattern, which every match is made by (regex.cpp's regexp_program); null where the
    // library keeps no more of them, and the matches then give the source and flags
    private program: Opaque | null = null;

    constructor(public source: string, public flags = "") {
        // TODO: finish flags - g, if it is provided it should change lastIndex
        // for now all regex changes lastIndex;
        for (const c of flags)
        {
            switch (c) {
                case "s": this.dotAll = true;
                    break;
                case "g": this.global = true;
                    break;
                case "d": this.hasIndices = true;
                    break;
                case "i": this.ignoreCase = true;
                    break;
                case "m": this.multiline = true;
                    break;
                case "y": this.sticky = true;
                    break;
                case "u": this.unicode = true;
                    break;
                case "v": this.unicodeSets = true;
                    break;
            }
        }

        // a pattern that can't be one is a SyntaxError here, as in JavaScript (TypeScriptCompiler#1899: `(?M-:a)` was
        // taken, and a property escape the engine knows not printed its message at the first match, which then failed)
        this.program = regexp_program(source, flags);
        if (this.program == null) {
            const problem = regexp_check(source, flags);
            if (problem != 0) {
                throw new SyntaxError("Invalid regular expression: /" + source + "/" + flags + ": " + regexpProblem(problem));
            }
        }
    }

    // the result reads the text it was found in (-mm=own: it may not outlive `s`, #207)
    @borrows("s")
    exec(s: string): MatchResults | null {
        return this.execOf(s, REGEXP_TEXT_UNKNOWN);
    }

    test(s: string) {
        if (this.sticky) {
            return this.testSticky(s);
        }

        if (this.global) {
            // as in exec: past the end the match fails
            if (this.lastIndex > 0 && this.lastIndex > s.length)
            {
                this.lastIndex = 0;
                return false;
            }

            const result = this.testAt(s, this.lastIndex, s.length);
            if (result >= 0)
            {
                this.lastIndex += <index> result;
                return true;
            }

            this.lastIndex = 0;
            return false;
        }

        return this.testAt(s, 0, s.length) >= 0;
    }

    // Where the first match starts, or -1. It gave where the match ends, less one: right only for
    // a match of one character.
    search(s: string): int {
        const cmatch = this.execAt(s, 0, null, s.length);
        if (!cmatch)
            return -1;

        const start = regexp_match_results_prefix_length(cmatch);
        regexp_free(cmatch);
        // (a sticky one is looked for at the start alone)
        return this.sticky && start != 0 ? -1 : <int>start;
    }    

    replace(s: string, replacement: string): string {
        // "g" replaces every match, which is what replaceAll does
        if (this.global)
            return this.replaceAll(s, replacement);

        // a sticky one replaces a match at lastIndex only (TypeScriptCompiler#2127)
        const from: index = this.sticky ? this.lastIndex : 0;
        if (from > 0 && from > s.length)
        {
            this.lastIndex = 0;
            return s;
        }

        const cmatch = this.execAt(s, from, null, s.length);
        if (cmatch && this.sticky && regexp_match_results_prefix_length(cmatch) != 0)
        {
            regexp_free(cmatch);
            this.lastIndex = 0;
            return s;
        }

        if (cmatch)
        {
            const r = regexp_match_results_format(cmatch, namedReplacementOf(this.source, replacement));

            const index = from + regexp_match_results_prefix_length(cmatch);
            const lastIndex = from + regexp_match_results_suffix_position(cmatch);
            if (this.sticky)
                this.lastIndex = lastIndex;

            // get formatted replacement: C's string, copied, then given back
            const len = (<string>r).length;
            let result = "".resize(len);
            boundedCopy(Ref(result[0]), len, r, len);
            
            regexp_free_string(r);
            regexp_free(cmatch);

            // do replacement
            return s.substring(0, index) + result + s.substring(lastIndex);
        }

        // no match: the string is given back unchanged
        if (this.sticky)
            this.lastIndex = 0;

        return s;
    }

    replaceAll(s: string, replacement: string): string {
        const r = this.replaceIn(s, namedReplacementOf(this.source, replacement));
        // no text comes back for a pattern that is not a regular expression
        if (r == null)
            throw new SyntaxError(`Invalid regular expression: /${this.source}/`);

        const len = (<string>r).length;
        let result = "".resize(len);
        boundedCopy(Ref(result[0]), len, r, len);
        regexp_free_string(r);
        return result;
    }

    // String.split with this as the separator: a piece between every two matches, then the
    // capture groups of the match (an unmatched group gives "", as string[] holds no undefined).
    // A negative limit is no limit (ToUint32 makes it huge). lastIndex is not used or changed, and
    // the match results are its own, so a MatchResults the caller holds from exec stays valid.
    split(s: string, limit = -1): string[] {
        let result: string[] = [];
        if (limit == 0)
            return result;

        const len = s.length;
        if (len == 0)
        {
            // an empty string the separator matches has no pieces
            const cmatch = this.execAt(s, 0, null, s.length);
            if (cmatch)
            {
                regexp_free(cmatch);
                return result;
            }

            result.push(s);
            return result;
        }

        let cmatch: Opaque | null = null;
        // (the text is looked at once, not by every search of it)
        const kind = textKind(s);
        // p: where the current piece starts, q: where the search goes on from
        let p: index = 0;
        let q: index = 0;
        while (q < len)
        {
            const found = this.execAt(s, q, cmatch, len);
            if (!found)
                break;

            cmatch = found;
            const start = q + regexp_match_results_prefix_length(cmatch);
            const end = q + regexp_match_results_suffix_position(cmatch);
            if (start >= len)
                break;

            // an empty match where the piece starts splits nothing: look one further on
            if (end == p)
            {
                q = pastCharacter(s, start);
                continue;
            }

            result.push(s.substring(p, start));
            if (result.length == limit)
            {
                regexp_free(cmatch);
                return result;
            }

            const size: int = <int>regexp_match_results_size(cmatch);
            for (let i: int = 1; i < size; i++)
            {
                const from = q + regexp_match_results_sub_match_position(cmatch, i);
                result.push(regexp_match_results_sub_match_matched(cmatch, i)
                    ? s.substring(from, from + regexp_match_results_sub_match_length(cmatch, i)) : "");
                if (result.length == limit)
                {
                    regexp_free(cmatch);
                    return result;
                }
            }

            p = end;
            q = end;
        }

        regexp_free(cmatch);

        result.push(s.substring(p));
        return result;
    }

    // other methods
    [Symbol.dispose]() {
        // (nothing of the pattern's own is kept: a match is given back by the search that made it, #254)
    }

    // `/a+/gi` (TypeScriptCompiler#2140); a pattern of none is `/(?:)/`, and a line break in it is `\n`
    toString(): string {
        return "/" + (this.source == "" ? "(?:)" : this.source.replaceAll("\n", "\\n")) + "/" + this.flags;
    }

    // (after the members lib.d.ts declares: a program calls those by their place in the class's table)
    // a match by the pattern's program, or by its source and flags where the RegExp has none
    private testAt(s: string, position: index, length: index): int {
        const program = this.program;
        if (program != null)
            return regexp_program_test(program, s, position, length);
        return regexp_test(this.source, this.flags, s, position, length, REGEXP_TEXT_UNKNOWN);
    }

    private execAt(s: string, position: index, cm: Opaque | null, length: index): Opaque | null {
        const program = this.program;
        if (program != null)
            return regexp_program_exec(program, s, position, cm, length);
        return regexp_exec(this.source, this.flags, s, position, cm, length, REGEXP_TEXT_UNKNOWN);
    }

    private replaceIn(s: string, replacement: string): Opaque {
        const program = this.program;
        if (program != null)
            return regexp_program_replace(program, this.global ? 1 : 0, s, replacement);
        return regexp_replace(this.source, this.flags, s, replacement);
    }

    // as exec: only a match that starts at lastIndex is one (TypeScriptCompiler#2127)
    private testSticky(s: string): boolean {
        if (this.lastIndex == 0 || this.lastIndex <= s.length)
        {
            const cmatch = this.execAt(s, this.lastIndex, null, s.length);
            if (cmatch)
            {
                const here = regexp_match_results_prefix_length(cmatch) == 0;
                const end = regexp_match_results_suffix_position(cmatch);
                regexp_free(cmatch);
                if (here)
                {
                    this.lastIndex += end;
                    return true;
                }
            }
        }

        this.lastIndex = 0;
        return false;
    }

    // exec for a caller that knows what the text is, REGEXP_TEXT_ASCII or REGEXP_TEXT_WIDE: match, matchAll, split and
    // the replaces look at the text once, where each exec of theirs would look at it again (#199)
    @borrows("s")
    execOf(s: string, kind: int): MatchResults | null {
        // (a pattern neither global nor sticky searches from the start, whatever lastIndex says)
        const moves = this.global || this.sticky;
        // past the end there is nothing to search, and nothing to read: as in JavaScript the
        // match fails and lastIndex goes back to 0 (at 0 there is nothing to ask the length for)
        if (moves && this.lastIndex > 0 && this.lastIndex > s.length)
        {
            this.lastIndex = 0;
            return null;
        }

        const lastIndex: index = moves ? this.lastIndex : 0;
        const cmatch = this.execAt(s, lastIndex, null, s.length);
        if (!cmatch)
        {
            if (moves)
                this.lastIndex = 0;

            return null;
        }

        // a sticky one matches where lastIndex is, and nowhere after it (TypeScriptCompiler#2127)
        if (this.sticky && regexp_match_results_prefix_length(cmatch) != 0)
        {
            regexp_free(cmatch);
            this.lastIndex = 0;
            return null;
        }

        if (moves)
            this.lastIndex = lastIndex + regexp_match_results_suffix_position(cmatch);

        if (__MEMORY_MODEL__ == "own") {
            const lending = new MatchResults(cmatch, this.hasIndices, lastIndex, this.source, "", <Opaque>s);
            regexp_free(cmatch);
            return lending;
        } else {
            const result = new MatchResults(cmatch, this.hasIndices, lastIndex, this.source, s);
            regexp_free(cmatch);
            return result;
        }
    }

    // The next match of a search for every one (`match` of a "g" pattern), as text, or null when there is no more. A
    // match nothing asks the groups of needs no result object: its text is the part of `s` between where it starts
    // and where it ends. lastIndex moves as in execOf (TypeScriptCompiler#2576).
    matchedOf(s: string): string | null {
        if (this.lastIndex > 0 && this.lastIndex > s.length)
        {
            this.lastIndex = 0;
            return null;
        }

        const lastIndex: index = this.lastIndex;
        const cmatch = this.execAt(s, lastIndex, null, s.length);
        if (!cmatch)
        {
            this.lastIndex = 0;
            return null;
        }

        const start = regexp_match_results_prefix_length(cmatch);
        const end = lastIndex + regexp_match_results_suffix_position(cmatch);
        regexp_free(cmatch);
        if (this.sticky && start != 0)
        {
            this.lastIndex = 0;
            return null;
        }

        this.lastIndex = end;
        return s.substring(lastIndex + start, end);
    }
}

namespace __String {

    function clone(this: string, add = "", right = false): string {
        return right ? add + this : this + add; // to clone string
    }
    function resize(this: string, newSize: index): string {
        this.length = newSize + 1;
        this[newSize] = <char>0;
        return this;
    }

    // As in JavaScript (TypeScriptCompiler#1951, #1958): only `at` counts a negative index from the end; an index outside
    // the string is undefined for `at` and codePointAt, "" for charAt, NaN for charCodeAt
    export function at(this: string, index: int): string | undefined {
        const len: int = this.length;
        if (index < 0) {
            index = index + len;
        }

        if (index < 0 || index >= len) {
            return undefined;
        }

        const found: string = this[index];
        return found;
    }

    export function charAt(this: string, index: int): string {
        if (index < 0 || index >= this.length) {
            return "";
        }

        return this[index];
    }    

    export function charCodeAt(this: string, index: int): number {
        if (index < 0 || index >= this.length) {
            return NaN;
        }

        const code: int = this[index];
        return code;
    }    

    export function codePointAt(this: string, index: int): number | undefined {
        if (index < 0 || index >= this.length) {
            return undefined;
        }

        const code: int = this[index];
        const point: number = code;
        return point;
    }    

    export function concat(this: string, ...other: string[]): string {
        let count = this.length;
        for (const item of other)
            count += item.length;
        const newString = this.resize(count);        
        let index = this.length;
        for (const item of other) {
            boundedCopy(Ref(newString[index]), sizeof<char>() * (count - index), Ref(item[0]), sizeof<char>() * item.length);
            index += item.length;
        }

        return newString;
    }       

    export function endsWith(this: string, searchString: string, endPosition: int = this.length): boolean {
        // a null check: "" is falsy, and an empty search string is found
        if (searchString == null)
        {
            return false;
        }

        // the end is clamped to [0, length]: past the end the suffix was read after the terminator
        let lenstr = endPosition;
        if (lenstr < 0)
        {
            lenstr = 0;
        }
        else if (lenstr > this.length)
        {
            lenstr = this.length;
        }

        const lensuffix = searchString.length;
        if (lensuffix > lenstr)
        {
            return false;
        }

        return strncmp(<string>Ref(this[lenstr - lensuffix]), searchString, lensuffix) == 0;
    }    

    export function includes(this: string, searchString: string, position = 0): boolean {
        // a null check: "" is falsy, and an empty search string is found
        if (searchString == null)
        {
            return false;
        }

        // the position is clamped to [0, length]: a negative one read before the string, and at
        // the end only "" is found, at the terminator
        if (position < 0)
        {
            position = 0;
        }
        else if (position > this.length)
        {
            position = this.length;
        }

        return strstr(<string>Ref(this[position]), searchString) != null;
    }      

    export function indexOf(this: string, searchString: string, position = 0): int {    
        // a null check: "" is falsy, and an empty search string is found
        if (searchString == null)
        {
            return -1;
        }

        // the position is clamped to [0, length], as in includes; at the end only "" is found
        if (position < 0)
        {
            position = 0;
        }
        else if (position > 0 && position > this.length)
        {
            position = this.length;
        }

        const found = strstr(<string>Ref(this[position]), searchString);
        if (found == null)
        {
            return -1;
        }

        return <index>found - <index>Ref(this[0]);
    }        

    export function isWellFormed(this: string): boolean {    
        // TODO: to be implemented
        return true;
    }    

    export function lastIndexOf(this: string, searchString: string, position: int = this.length): int {
        // the position is clamped to [0, length] first: past the end the search read after the
        // terminator, and "" is found at the clamped position
        if (position < 0)
        {
            position = 0;
        }
        else if (position > this.length)
        {
            position = this.length;
        }

        // a null check: "" is falsy
        if (searchString == null)
        {
            return -1;
        }

        const searchStringLen = searchString.length;
        if (searchStringLen == 0)
        {
            return position;
        }

        for (let i = position; i >= 0; i--)
        {
            const found = strncmp(<string>Ref(this[i]), searchString, searchStringLen);
            if (found == 0)
            {
                return <index>Ref(this[i]) - <index>Ref(this[0]);
            }
        }

        return -1;
    }     

    // `options.sensitivity` "base" or "accent": letters that differ only in case are equal, as JavaScript's Intl.Collator
    // has them (TypeScriptCompiler#1790)
    export function localeCompare(this: string, compareString: string, locale = "", options?: { sensitivity?: string, numeric?: boolean }): int {
        const sensitivity = options !== undefined ? options.sensitivity : undefined;
        // `numeric: true`: a run of digits is compared by its value, "9" before "10", as Intl.Collator's numeric collation
        // has it (TypeScriptCompiler#1977); the text between the runs as without it
        if (options !== undefined && options.numeric === true) {
            // the letters first over the whole texts, then, for a tie, their accents and case, as collation levels go
            const letters = numericCollated(this, compareString, locale, true);
            if (letters != 0 || sensitivity === "base" || sensitivity === "accent") {
                return letters;
            }

            return numericCollated(this, compareString, locale, false);
        }

        if (sensitivity === "base" || sensitivity === "accent") {
            const left = this.toLowerCase();
            const right = compareString.toLowerCase();
            if (left === right) {
                return 0;
            }

            return left.localeCompare(right, locale);
        }

        // the letters first, case aside, then their accents, then their case - lower before upper - as JavaScript's
        // collation has it (TypeScriptCompiler#1857): "éclair" goes between "banana" and "Zebra", "resume" before "résumé",
        // "a" before "A". The C library's collation put an accented letter before every other, and in the C locale (a
        // Linux run) every capital before every small letter
        if (this === compareString) {
            return 0;
        }

        // two texts of printable ASCII, in the system's own locale: the bytes tell, with no text made and
        // no locale set (#201)
        if (options === undefined && ordersAsPlain(locale)) {
            const plain = plainCompare(this, compareString);
            if (plain != PLAIN_COMPARE_NONE) {
                return plain;
            }
        }

        const letters = accentFolded(this).toLowerCase();
        const otherLetters = accentFolded(compareString).toLowerCase();
        if (letters !== otherLetters) {
            const result = collate(letters, otherLetters, locale);
            return result < 0 ? -1 : result > 0 ? 1 : 0;
        }

        const lower = this.toLowerCase();
        const otherLower = compareString.toLowerCase();
        if (lower !== otherLower) {
            if (accentFolded(lower) === lower) {
                return -1;
            }

            if (accentFolded(otherLower) === otherLower) {
                return 1;
            }

            return lower < otherLower ? -1 : 1;
        }

        return this < compareString ? 1 : -1;
    }

    export function match(this: string, expr: RegExp): RegExpMatchArray | null {
        if (!expr.global)
        {
            const result = expr.exec(this);
            if (result != null)
            {
                // -mm=own: into a local first, which the return then moves (as matchAll's yield does)
                const groups: RegExpMatchArray = matchOf(result, this, expr);
                return groups;
            }

            return null;
        }

        // the whole string is searched, whatever lastIndex an earlier test/exec left
        expr.lastIndex = 0;

        const results: RegExpMatchArray = newMatch(-1, this, expr);
        while (true)
        {
            const matched = expr.matchedOf(this);
            if (matched == null)
                break;

            results.add(matched);
            if (!skipEmptyMatch(this, expr, matched))
                break;
        }

        // null when nothing matched, as in JavaScript (TypeScriptCompiler#1955: `s.match(/x/g) ?? []`, `if (!m)` went wrong)
        if (results.length == 0)
            return null;

        return results;
    }

    @borrows("this", "expr")
    export function *matchAll(this: string, expr: RegExp): Iterator<RegExpMatchArray> {
        // as in JavaScript; a non-global exec never moves lastIndex, so this looped forever
        if (!expr.global)
            throw new TypeError("matchAll must be called with a global RegExp");

        // unlike JavaScript, which starts a copy of expr at its lastIndex, the whole string is
        // searched and expr.lastIndex is 0 again once all matches are read
        expr.lastIndex = 0;

        // typed, as `more` below: textKind is declared after the generator's state is laid out
        const kind: int = textKind(this);
        while (true)
        {
            const result = expr.execOf(this, kind);
            if (result == null)
                break;

            // -mm=own: groups is read only to be yielded, so the yield moves it to the caller
            const groups: RegExpMatchArray = matchOf(result, this, expr);
            // typed: skipEmptyMatch is declared below, after the generator's state is laid out
            const more: boolean = skipEmptyResult(this, expr, result);
            yield groups;
            if (!more)
                break;
        }
    }

    function skipEmptyResult(s: string, expr: RegExp, result: MatchResults): boolean {
        return skipEmptyMatch(s, expr, result.get(0)!);
    }

    // A match holds the text searched and the pattern. Under -mm=own one that outlives them holds copies: there every
    // match of matchAll copies the text
    function newMatch(index: number, s: string, expr: RegExp): RegExpMatchArray {
        if (__MEMORY_MODEL__ === "own") {
            return new RegExpMatchArray(index, s.clone(), expr.source.clone());
        } else {
            return new RegExpMatchArray(index, s, expr.source);
        }
    }

    function matchOf(result: MatchResults, s: string, expr: RegExp): RegExpMatchArray {
        const groups = newMatch(result.index, s, expr);
        for (let i = 0; i < result.length; i++) groups.add(result.get(i));
        return groups;
    }

    // A global exec that matched the empty string leaves lastIndex where it was, and the next
    // exec finds the same match again: move one on, as JavaScript does. Past the end there is
    // nothing more to search (exec would read beyond the string): lastIndex goes back to 0 and
    // false says to stop.
    function skipEmptyMatch(s: string, expr: RegExp, matched: string): boolean {
        if (matched.length == 0)
            expr.lastIndex = <int>pastCharacter(s, expr.lastIndex);

        if (expr.lastIndex > s.length)
        {
            expr.lastIndex = 0;
            return false;
        }

        return true;
    }

    // The text in a Unicode normalization form: "NFC" (the default) composes, "NFD" decomposes, "NFKC" and "NFKD" also
    // fold compatibility characters ("ﬁ" is "fi"), as JavaScript does (TypeScriptCompiler#1979). Any other form is a
    // RangeError. ASCII text is the same in every form.
    export function normalize(this: string, form?: string): string {
        const name = form === undefined ? "NFC" : form;
        const code = name == "NFC" ? 0 : name == "NFD" ? 1 : name == "NFKC" ? 2 : name == "NFKD" ? 3 : -1;
        if (code < 0) {
            throw new RangeError("The normalization form should be one of NFC, NFD, NFKC, NFKD.");
        }

        if (isAscii(this)) {
            return this;
        }

        const r = string_normalize(this, code);
        const len = (<string>r).length;
        let result = "".resize(len);
        boundedCopy(Ref(result[0]), len, r, len);
        regexp_free_string(r);
        return result;
    }

    function pad(addSize: index, padString: string): string {
        // nothing to fill it with
        if (padString.length == 0) return "";
        let newPadString = "".resize(addSize);
        let padStringIndex = 0;
        const padStringLength = padString.length;
        for (let i = 0; i < addSize; i++) {
            newPadString[i] = padString[padStringIndex++];
            if (padStringIndex >= padStringLength) {
                padStringIndex = 0;
            }
        }

        return newPadString;
    }

    export function padEnd(this: string, targetLength: index, padString = " "): string {
        if (targetLength <= this.length) {
            return this;
        }

        return this.clone(pad(targetLength - this.length, padString));
    }

    export function padStart(this: string, targetLength: index, padString = " "): string {
        if (targetLength <= this.length) {
            return this;
        }

        return this.clone(pad(targetLength - this.length, padString), true);
    }    
    
    export function repeat(this: string, count: int): string {
        if (count < 0) throw new RangeError();
        if (count == 0) return "";

        let newSize = this.length * count;
        const newString = this.resize(newSize);        
        let index = this.length;
        const byteSize = sizeof<char>() * this.length;
        // the clone holds the first copy already: count - 1 more fill the string, and one more
        // wrote past its end
        for (let i = 1; i < count; i++) {
            boundedCopy(Ref(newString[index]), sizeof<char>() * (newSize - index), this, byteSize);
            index += this.length;
        }

        return newString;        
    }

    // the replacement of a string pattern found at `found`, its `$$`, `$&`, `` $` `` and `$'` read as JavaScript reads them
    // (TypeScriptCompiler#1947); any other `$` is itself
    function substituted(this: string, replacement: string, pattern: string, found: int): string {
        if (replacement.indexOf("$") == -1)
            return replacement;

        const parts: string[] = [];
        const len = replacement.length;
        let from = 0;
        for (let i = 0; i + 1 < len; i++) {
            if (replacement[i] != "$")
                continue;

            const next = replacement[i + 1];
            let put = "";
            if (next == "$")
                put = "$";
            else if (next == "&")
                put = pattern;
            else if (next == "`")
                put = this.substring(0, found);
            else if (next == "'")
                put = this.substring(found + pattern.length);
            else
                continue;

            parts.push(replacement.substring(from, i));
            parts.push(put);
            i++;
            from = i + 1;
        }

        parts.push(replacement.substring(from));
        return textOfParts(parts);
    }

    export function replace(this: string, pattern: string | RegExp, replacement: string): string {
        if (typeof pattern == "string") {
            const index = this.indexOf(pattern);
            if (index == -1)
                return this;
            return this.substring(0, index) + this.substituted(replacement, pattern, index) + this.substring(index + pattern.length);
        }
        else
        {
            return pattern.replace(this, replacement);
        }
    }
    
    // `s.replace(pattern, f)` and, with `all`, `s.replaceAll(pattern, f)`: the compiler calls it when f is a function. f is
    // given what JavaScript gives it - the match, its groups, where it is, the string - the place as text, as each is here
    export function __replaceWith(this: string, pattern: string | RegExp, all: boolean, f: (match: string, ...rest: string[]) => string): string {
        const parts: string[] = [];
        const len = this.length;
        let from: index = 0;
        if (typeof pattern == "string") {
            let at: index = 0;
            while (at <= len) {
                const found = this.indexOf(pattern, at);
                if (found == -1 || (found >= len && pattern != ""))
                    break;

                parts.push(this.substring(from, found));
                // (the string itself, not a copy for each match, #233; under -mm=own a value has one owner)
                if (__MEMORY_MODEL__ == "own") {
                    parts.push(f(pattern + "", `${found}`, this + ""));
                } else {
                    parts.push(f(pattern, `${found}`, this));
                }

                from = found + pattern.length;
                at = pattern == "" ? from + 1 : from;
                if (!all)
                    break;
            }
        }
        else
        {
            if (all && !pattern.global)
                throw new TypeError("replaceAll must be called with a global RegExp");

            // the whole string is searched, as for a match with the "g" flag
            pattern.lastIndex = 0;
            const kind = textKind(this);
            while (true)
            {
                const start = pattern.global ? pattern.lastIndex : 0;
                const result = pattern.execOf(this, kind);
                if (result == null)
                    break;

                const matched = result.get(0)!;
                const found = start + result.start;
                const rest: string[] = [];
                for (let i = 1; i < result.length; i++)
                    rest.push(result.get(i) ?? "");

                rest.push(`${found}`);
                // (the string itself, not a copy for each match, #233; under -mm=own a value has one owner)
                if (__MEMORY_MODEL__ == "own") {
                    rest.push(this + "");
                } else {
                    rest.push(this);
                }
                parts.push(this.substring(from, found));
                from = found + matched.length;
                parts.push(f(matched + "", ...rest));
                if (!pattern.global || !skipEmptyMatch(this, pattern, matched))
                    break;
            }
        }

        parts.push(this.substring(from));
        return textOfParts(parts);
    }

    // ...and with the groups as they are, undefined for one that took no part in the match (TypeScriptCompiler#2372): the
    // compiler calls it when f is written to take one that may be. `__replaceWith` gives "" for it
    export function __replaceWithGroups(this: string, pattern: RegExp, all: boolean, f: (match: string, ...rest: (string | undefined)[]) => string): string {
        const parts: string[] = [];
        let from: index = 0;
        if (all && !pattern.global)
            throw new TypeError("replaceAll must be called with a global RegExp");

        // the whole string is searched, as for a match with the "g" flag
        pattern.lastIndex = 0;
        const kind = textKind(this);
        while (true)
        {
            const start = pattern.global ? pattern.lastIndex : 0;
            const result = pattern.execOf(this, kind);
            if (result == null)
                break;

            const matched = result.get(0)!;
            const found = start + result.start;
            const rest: (string | undefined)[] = [];
            for (let i = 1; i < result.length; i++)
                rest.push(result.get(i));

            rest.push(`${found}`);
            // (the string itself, not a copy for each match, #233; under -mm=own a value has one owner)
            if (__MEMORY_MODEL__ == "own") {
                rest.push(this + "");
            } else {
                rest.push(this);
            }
            parts.push(this.substring(from, found));
            from = found + matched.length;
            parts.push(f(matched + "", ...rest));
            if (!pattern.global || !skipEmptyMatch(this, pattern, matched))
                break;
        }

        parts.push(this.substring(from));
        return textOfParts(parts);
    }

    export function replaceAll(this: string, pattern: string | RegExp, replacement: string): string {
        if (typeof pattern == "string") {
            if (pattern == "") {
                // An empty pattern matches at every position, including before the
                // first character and after the last one, and never consumes any
                // input: every original character is preserved.
                let parts: string[] = [];
                let at = 0;
                parts.push(this.substituted(replacement, pattern, at));
                for (const ch of this) {
                    parts.push(ch);
                    at += ch.length;
                    parts.push(this.substituted(replacement, pattern, at));
                }

                return textOfParts(parts);
            }

            let index = 0;
            let parts: string[] = [];
            let len = this.length;
            while (true)
            {
                const found = this.indexOf(pattern, index);
                // indexOf(pattern, position) returns `this.length` (not -1) once
                // position is past the end of the string, even for a non-empty
                // pattern that can never match there; `found >= len` catches that
                // so the loop terminates instead of looping forever re-finding
                // the same out-of-range "match".
                if (found == -1 || found >= len)
                {
                    parts.push( this.substring(index) );
                    break;
                }

                parts.push( this.substring(index, found) + this.substituted(replacement, pattern, found) );
                index = found + pattern.length;
            }

            return textOfParts(parts);
        }
        else
        {
            // as in JavaScript: a RegExp without "g" is a mistake, not a single replacement
            if (!pattern.global)
                throw new TypeError("replaceAll must be called with a global RegExp");

            return pattern.replaceAll(this, replacement);
        }
    }

    // a string is a pattern, as `new RegExp(s)` makes one (TypeScriptCompiler#1869: it crashed)
    export function search(this: string, regexp: string | RegExp): int {
        if (typeof regexp == "string") {
            return new RegExp(<string>regexp).search(this);
        }

        return (<RegExp>regexp).search(this);
    }

    export function slice(this: string, indexStart: int = 0, indexEnd: int = this.length): string {

        const len: int = this.length;
        if (indexStart < 0) {
            if (-len <= indexStart) {
                indexStart = indexStart + len;
            } else {
                indexStart = 0;
            }
        } else if (indexStart >= len) {
            return "";
        }

        if (indexEnd < 0) {
            if (-len <= indexEnd) {
                indexEnd = indexEnd + len;
            } else {
                indexEnd = 0;
            }
        } else if (indexEnd >= len) {
            indexEnd = len;
        }

        // an end at or before the start is empty - slice does not swap, as substring does; the
        // count was negative and the copy ran past the result (#27)
        if (indexEnd <= indexStart) {
            return "";
        }

        // the whole of it is itself: a text is never changed, so no copy is made (TypeScriptCompiler#2592)
        if (indexStart == 0 && indexEnd == len) {
            return this;
        }

        const count = indexEnd - indexStart;
        const newString = "".resize(count);
        boundedCopy(Ref(newString[0]), sizeof<char>() * count, Ref(this[indexStart]), sizeof<char>() * count);
        return newString;
    }

    export function split(this: string, separator?: string | RegExp, limit?: int): string[] {

        if (limit != undefined && limit == 0)
            return [];

        if (separator == undefined)
        {
            return [this];        
        }
        else if (typeof separator == "string")
        {
            let result: string[] = [];
            if (separator == "")
            {
                // split every char;
                for (const v of this)
                {
                    if (limit != undefined && limit > 0 && result.length >= limit) break;
                    result.push(v);
                }

                return result;
            }

            // a piece before every separator and one after the last, empty ones too (`"a,".split(",")` is two, and `""` one);
            // a negative limit is no limit, as in JavaScript
            // the lengths once: each is a walk to the text's end, and one for every piece made the time grow with the
            // square of the text
            const len: int = this.length;
            const separatorLength: int = separator.length;
            let pos: int = 0;
            while (true) {
                const found = strstr(<string>Ref(this[pos]), separator);
                if (found == null) {
                    result.push(pieceOf(this, pos, len));
                    break;
                }

                const matchPos: int = <index>found - <index>Ref(this[0]);
                result.push(pieceOf(this, pos, matchPos));
                if (limit != undefined && limit > 0 && result.length >= limit) {
                    break;
                }

                pos = matchPos + separatorLength;
            }

            return result;    
        }   
        else
        {
            return separator.split(this, limit != undefined ? limit : -1);
        } 
    }
    
    export function startsWith(this: string, searchString: string, position = 0): boolean {
        // a null check: "" is falsy, and an empty search string is found
        if (searchString == null)
        {
            return false;
        }

        const lensuffix = searchString.length;
        if (position > this.length)
        {
            return false;
        }

        // a negative position is 0: it read before the string
        if (position < 0)
        {
            position = 0;
        }

        return strncmp(<string>Ref(this[position]), searchString, lensuffix) == 0;
    }    

    // `length` characters from `start`; a negative start counts from the end
    export function substr(this: string, start: int, length: int = this.length): string {
        if (start < 0) {
            start = start + this.length;
            if (start < 0) {
                start = 0;
            }
        } else if (start >= this.length) {
            return "";
        }

        if (length <= 0) {
            return "";
        }

        if (length > this.length - start) {
            length = this.length - start;
        }

        return this.substring(start, start + length);
    }

    export function substring(this: string, indexStart: int, indexEnd: int = this.length): string {
        const len: int = this.length;
        if (indexStart < 0) {
            indexStart = 0;
        } else if (indexStart >= len) {
            indexStart = len;
        }

        if (indexEnd < 0) {
            indexEnd = 0;
        } else if (indexEnd >= len) {
            indexEnd = len;
        }

        if (indexStart == indexEnd) {
            return "";
        }

        if (indexStart > indexEnd) {
            [indexStart, indexEnd] = [indexEnd, indexStart];
        }

        // the whole of it is itself: a text is never changed, so no copy is made (TypeScriptCompiler#2592)
        if (indexStart == 0 && indexEnd == len) {
            return this;
        }

        const count = indexEnd - indexStart;
        const newString = "".resize(count);
        boundedCopy(Ref(newString[0]), sizeof<char>() * count, Ref(this[indexStart]), sizeof<char>() * count);
        return newString;        
    }

    export function toLocaleLowerCase(this: string, locale = ""): string {
        // (no locale changes the letters another way here, and none is set for it, #237)
        return this.toLowerCase();
    }

    export function toLocaleUpperCase(this: string, locale = ""): string {
        // (no locale changes the letters another way here, and none is set for it, #237)
        return this.toUpperCase();
    }

    // One pass over an ASCII text, which most are: each byte's case is changed as it is checked, with no call into the C
    // library for it (#203). A text with a byte past ASCII is done over by its code points
    export function toLowerCase(this: string): string {
        const lower = this.clone();
        const len: int = this.length;
        let seen: int = 0;
        for (let i: int = 0; i < len; i++) {
            const c: int = <int>this[i];
            seen |= c;
            lower[i] = <char>(c >= 65 && c <= 90 ? c + 32 : c);
        }

        if ((seen & 0x80) != 0) return caseMapped(this, false);
        return lower;
    }

    export function toString(this: string): string {
        return this;
    }

    export function toUpperCase(this: string): string {
        const upper = this.clone();
        const len: int = this.length;
        let seen: int = 0;
        for (let i: int = 0; i < len; i++) {
            const c: int = <int>this[i];
            seen |= c;
            upper[i] = <char>(c >= 97 && c <= 122 ? c - 32 : c);
        }

        if ((seen & 0x80) != 0) return caseMapped(this, true);
        return upper;
    }

    export function toWellFormed(this: string): string {
        // TODO: finish it
        return this;
    }    

    // the first character that is not a space, or the length when every one is. A space is what the C library's
    // isspace says of an ASCII character - a blank, or a tab, a line feed, a vertical tab, a form feed, a carriage
    // return (9 to 13) - asked here, not by a call for each character (TypeScriptCompiler#2592)
    function trimmedStart(this: string): int {
        const len: int = this.length;
        for (let i: int = 0; i < len; i++) {
            const c: int = <int>this[i];
            if (!(c == 32 || (c >= 9 && c <= 13))) return i;
        }

        return len;
    }

    // one past the last character that is not a space, or 0 when every one is: substring's end is
    // exclusive, and the end used to be the last kept character, so it was dropped
    function trimmedEnd(this: string): int {
        for (let i: int = this.length - 1; i >= 0; i--) {
            const c: int = <int>this[i];
            if (!(c == 32 || (c >= 9 && c <= 13))) return i + 1;
        }

        return 0;
    }

    // (a text with no space at either end is itself: substring makes no copy of the whole)
    export function trim(this: string): string {
        const start = this.trimmedStart();
        return start == this.length ? "" : this.substring(start, this.trimmedEnd());
    }

    export function trimStart(this: string): string {
        return this.substring(this.trimmedStart());
    }    

    export function trimEnd(this: string): string {
        return this.substring(0, this.trimmedEnd());
    }    

    export function valueOf(this: string): string {
        return this;
    }    
}

/*
class StringIterator implements ClassIterator<string> {

    private #index = 0;

    public constructor(private value: string) {
    }

    public next(): IterateResult<string> {
        if (this.#index >= this.value.length) return { value: undefined, done: true };
        return { value: this.value[this.#index++], done: false };
    }
}
*/

// what a match is told of the text it searches (regex.cpp has the same numbers): nothing, that all of it is ASCII, or
// that it has characters past ASCII
const REGEXP_TEXT_UNKNOWN: int = -1;
const REGEXP_TEXT_ASCII: int = 0;
const REGEXP_TEXT_WIDE: int = 1;

function textKind(text: string): int {
    return isAscii(text) ? REGEXP_TEXT_ASCII : REGEXP_TEXT_WIDE;
}

// Does the system's locale put ASCII letters and digits in the order of their bytes, case aside? English does, and
// the C locale; Danish ("aa" after "z"), Czech ("ch" after "h") and others do not, so only the ones known to are taken.
// Asked once: 0 not yet, 1 yes, 2 no. (wasm has no locale: its strcoll compares the bytes)
let __collationKind: int = 0;
// has the C library been given the system's locale for its collation?
let __collationSet: boolean = false;
// The two texts in the order of a locale, "" the system's. The system's is set once, not twice for each comparison
// (#237): setting it took four fifths of a comparison's time. After another one the system's is set again.
function collate(text: string, other: string, locale: string): int {
    if (ordersAsPlain(locale)) {
        const plain = plainCompare(text, other);
        if (plain != PLAIN_COMPARE_NONE) {
            return plain;
        }
    }

    if (locale.length != 0) {
        setlocale (LC_COLLATE, locale);
        const result = strcoll(text, other);
        setlocale (LC_COLLATE, "");
        __collationSet = true;
        return result;
    }

    if (!__collationSet) {
        setlocale (LC_COLLATE, "");
        __collationSet = true;
    }

    return strcoll(text, other);
}

// is the order of printable ASCII in this locale, "" the system's, the one of plainCompare?
function ordersAsPlain(locale: string): boolean {
    return locale.length == 0 ? collationIsPlain() : locale == "en" || locale.startsWith("en-") || locale.startsWith("en_");
}

function collationIsPlain(): boolean {
    if (__collationKind == 0) {
        const given = setlocale(LC_COLLATE, "");
        let plain = true;
        if (given != null) {
            const name = <string>given;
            plain = name == "C" || name == "POSIX" || name.startsWith("C.") || name.startsWith("en_") || name.startsWith("en-")
                || name.startsWith("English_");
        }

        __collationKind = plain ? 1 : 2;
    }

    return __collationKind == 1;
}

// localeCompare of two texts of printable ASCII alone, without making a text or setting the locale: the letters first,
// case aside, a shorter text before a longer one that starts with it; then, for the same letters, lower case before
// upper. PLAIN_COMPARE_NONE when a text has anything else in it. Only in a locale that has no order of its own (ordersAsPlain)
const PLAIN_COMPARE_NONE: int = 2;
// The place of each byte in the order of JavaScript's collation: a space, punctuation and signs, digits, letters - each
// a character of its own, where the C library's collation skips a hyphen at first (#240). `~`: not in it
const PLAIN_ORDER = "~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~!'+7A86*,-3;$#)4BCDEFGHIJK&%<=>(2LMNOPQRSTUVWXYZ[\\]^_`abcde.5/:\"9LMNOPQRSTUVWXYZ[\\]^_`abcde0?1@~";
function plainOrder(byte: int): int {
    return byte < 0x80 ? <int>PLAIN_ORDER[byte] : 0x7E;
}

function plainCompare(text: string, other: string): int {
    const len: int = text.length;
    const otherLen: int = other.length;
    const common: int = len < otherLen ? len : otherLen;
    // by the letters, and by their case where the letters are the same
    let letters: int = 0;
    let cases: int = 0;
    for (let i: int = 0; i < common; i++) {
        const a: int = <int>text[i] & 0xFF;
        const b: int = <int>other[i] & 0xFF;
        const la: int = plainOrder(a);
        const lb: int = plainOrder(b);
        if (la == 0x7E || lb == 0x7E) {
            return PLAIN_COMPARE_NONE;
        }

        if (letters == 0) {
            if (la != lb) {
                letters = la < lb ? -1 : 1;
            } else if (cases == 0 && a != b) {
                // (the lower one is the greater byte)
                cases = a > b ? -1 : 1;
            }
        }
    }

    for (let i: int = common; i < len; i++) {
        if (plainOrder(<int>text[i] & 0xFF) == 0x7E) return PLAIN_COMPARE_NONE;
    }

    for (let i: int = common; i < otherLen; i++) {
        if (plainOrder(<int>other[i] & 0xFF) == 0x7E) return PLAIN_COMPARE_NONE;
    }

    if (letters != 0) return letters;
    if (len != otherLen) return len < otherLen ? -1 : 1;
    return cases;
}

// are all the bytes of the text ASCII (below 0x80)?
function isAscii(text: string): boolean {
    const len: int = text.length;
    for (let i: int = 0; i < len; i++) {
        if ((<int>text[i] & 0x80) != 0) return false;
    }

    return true;
}

// The upper case of a code point, in the scripts most text uses: ASCII, Latin-1, Latin Extended-A, Greek and
// Cyrillic (TypeScriptCompiler#1825); any other is itself
function upperCodePoint(c: int): int {
    if (c >= 0x61 && c <= 0x7A) return c - 0x20;
    if (c < 0xB5) return c;
    if (c == 0xB5) return 0x39C;
    if (c >= 0xE0 && c <= 0xFE && c != 0xF7) return c - 0x20;
    if (c == 0xFF) return 0x178;
    if (c >= 0x100 && c <= 0x17F) {
        if (c == 0x131) return 0x49;
        if (c == 0x17F) return 0x53;
        if ((c >= 0x139 && c <= 0x148) || (c >= 0x179 && c <= 0x17E)) return (c & 1) == 0 ? c - 1 : c;
        if (c == 0x138 || c == 0x149 || c == 0x178) return c;
        return (c & 1) == 1 ? c - 1 : c;
    }

    // the digraphs of Latin Extended-B, each a capital, a titlecase and a small letter: ǅ, ǆ upper are Ǆ (#2046)
    if (c >= 0x1C4 && c <= 0x1CC) return c - (c - 0x1C4) % 3;
    if (c >= 0x1F1 && c <= 0x1F3) return 0x1F1;
    if (c >= 0x3B1 && c <= 0x3C9) return c == 0x3C2 ? 0x3A3 : c - 0x20;
    if (c == 0x3AC) return 0x386;
    if (c >= 0x3AD && c <= 0x3AF) return c - 0x25;
    if (c == 0x3CC) return 0x38C;
    if (c >= 0x3CD && c <= 0x3CE) return c - 0x3F;
    if (c >= 0x430 && c <= 0x44F) return c - 0x20;
    if (c >= 0x450 && c <= 0x45F) return c - 0x50;
    return c;
}

// the lower case of a code point, as upperCodePoint
function lowerCodePoint(c: int): int {
    if (c >= 0x41 && c <= 0x5A) return c + 0x20;
    if (c < 0xC0) return c;
    if (c >= 0xC0 && c <= 0xDE && c != 0xD7) return c + 0x20;
    if (c == 0x178) return 0xFF;
    if (c >= 0x100 && c <= 0x17F) {
        if (c == 0x130) return 0x69;
        if ((c >= 0x139 && c <= 0x148) || (c >= 0x179 && c <= 0x17E)) return (c & 1) == 1 ? c + 1 : c;
        if (c == 0x131 || c == 0x138 || c == 0x149 || c == 0x17F) return c;
        return (c & 1) == 0 ? c + 1 : c;
    }

    // (Ǆ, ǅ lower are ǆ, #2046)
    if (c >= 0x1C4 && c <= 0x1CC) return c + 2 - (c - 0x1C4) % 3;
    if (c >= 0x1F1 && c <= 0x1F3) return 0x1F3;
    if (c >= 0x391 && c <= 0x3A9 && c != 0x3A2) return c + 0x20;
    if (c == 0x386) return 0x3AC;
    if (c >= 0x388 && c <= 0x38A) return c + 0x25;
    if (c == 0x38C) return 0x3CC;
    if (c >= 0x38E && c <= 0x38F) return c + 0x3F;
    if (c >= 0x410 && c <= 0x42F) return c + 0x20;
    if (c >= 0x400 && c <= 0x40F) return c + 0x50;
    return c;
}

// whether a code point has a case: a letter upperCodePoint or lowerCodePoint changes, or one of those it gives
function isCasedCodePoint(c: int): boolean {
    return upperCodePoint(c) != c || lowerCodePoint(c) != c || c == 0xDF || c == 0x149 || c == 0x138;
}

// the code point at byte i of UTF-8 text (-1 past the end), as caseMapped reads it
// where the character after the one at `i` starts: a character past ASCII is several bytes (TypeScriptCompiler#2265)
function pastCharacter(text: string, i: index): index {
    let next: index = i + 1;
    while (next < text.length && (<int>text[next] & 0xC0) == 0x80)
        next++;

    return next;
}

function codePointAtByte(text: string, i: int): int {
    const len: int = text.length;
    if (i >= len) return -1;
    const b0: int = <int>text[i] & 0xFF;
    if (b0 >= 0xF0 && i + 3 < len) {
        return ((b0 & 0x07) << 18) | ((<int>text[i + 1] & 0x3F) << 12) | ((<int>text[i + 2] & 0x3F) << 6) | (<int>text[i + 3] & 0x3F);
    }

    if (b0 >= 0xE0 && i + 2 < len) {
        return ((b0 & 0x0F) << 12) | ((<int>text[i + 1] & 0x3F) << 6) | (<int>text[i + 2] & 0x3F);
    }

    if (b0 >= 0xC0 && i + 1 < len) {
        return ((b0 & 0x1F) << 6) | (<int>text[i + 1] & 0x3F);
    }

    return b0;
}

// The text with each code point's case changed (strings are UTF-8): `"äöü".toUpperCase()` is "ÄÖÜ", "ß" upper is
// "SS", as in JavaScript. A byte that does not start a code point is kept as it is. And Unicode's special casing
// (#2046): "İ" lower is "i" and a combining dot above (U+0307), and a capital sigma ending a word is the final "ς".
function caseMapped(text: string, upper: boolean): string {
    const buffer: char[] = [];
    const len: int = text.length;
    let i: int = 0;
    let previousCased = false;
    while (i < len) {
        const b0: int = <int>text[i] & 0xFF;
        let code: int = b0;
        let size: int = 1;
        if (b0 >= 0xF0 && i + 3 < len) {
            code = ((b0 & 0x07) << 18) | ((<int>text[i + 1] & 0x3F) << 12) | ((<int>text[i + 2] & 0x3F) << 6) | (<int>text[i + 3] & 0x3F);
            size = 4;
        } else if (b0 >= 0xE0 && i + 2 < len) {
            code = ((b0 & 0x0F) << 12) | ((<int>text[i + 1] & 0x3F) << 6) | (<int>text[i + 2] & 0x3F);
            size = 3;
        } else if (b0 >= 0xC0 && i + 1 < len) {
            code = ((b0 & 0x1F) << 6) | (<int>text[i + 1] & 0x3F);
            size = 2;
        }

        if (upper && code == 0xDF) {
            buffer.push(<char>0x53);
            buffer.push(<char>0x53);
        } else if (!upper && code == 0x130) {
            buffer.push(<char>0x69);
            utf8Push(buffer, 0x307);
        } else if (!upper && code == 0x3A3 && previousCased && !isCasedCodePoint(codePointAtByte(text, i + size))) {
            utf8Push(buffer, 0x3C2);
        } else if (size == 1 && b0 >= 0x80) {
            buffer.push(<char>b0);
        } else {
            utf8Push(buffer, upper ? upperCodePoint(code) : lowerCodePoint(code));
        }

        previousCased = isCasedCodePoint(code);
        i += size;
    }

    buffer.push(<char>0);
    // a copy: buffer goes with this function
    return <string><Opaque>Ref(buffer[0]) + "";
}

// the end of the run of ASCII digits, or of other characters, that starts at `from`
function runEnd(text: string, from: int, digits: boolean): int {
    let i = from;
    while (i < text.length) {
        const code = text.charCodeAt(i);
        if ((code >= 48 && code <= 57) != digits) {
            break;
        }

        i++;
    }

    return i;
}

// localeCompare with `numeric: true` (TypeScriptCompiler#1977): the texts taken run by run, a run of digits against a
// run of digits by its value (leading zeros aside), anything else as localeCompare has it. A run ends only at an ASCII
// digit, so no run cuts a character's bytes apart.
function numericCollated(text: string, other: string, locale: string, caseless: boolean): int {
    let i = 0;
    let j = 0;
    while (i < text.length && j < other.length) {
        const isDigit = (code: int) => code >= 48 && code <= 57;
        const digits = isDigit(text.charCodeAt(i));
        const otherDigits = isDigit(other.charCodeAt(j));
        const end = runEnd(text, i, digits);
        const otherEnd = runEnd(other, j, otherDigits);
        if (digits && otherDigits) {
            let a = i;
            while (a < end - 1 && text.charCodeAt(a) == 48) a++;
            let b = j;
            while (b < otherEnd - 1 && other.charCodeAt(b) == 48) b++;
            if (end - a != otherEnd - b) {
                return end - a < otherEnd - b ? -1 : 1;
            }

            const run = text.substring(a, end);
            const otherRun = other.substring(b, otherEnd);
            if (run != otherRun) {
                return run < otherRun ? -1 : 1;
            }
        } else {
            const run = caseless ? accentFolded(text.substring(i, end)).toLowerCase() : text.substring(i, end);
            const otherRun = caseless ? accentFolded(other.substring(j, otherEnd)).toLowerCase() : other.substring(j, otherEnd);
            const result = run.localeCompare(otherRun, locale);
            if (result != 0) {
                return result;
            }
        }

        i = end;
        j = otherEnd;
    }

    if (i < text.length) {
        return 1;
    }

    return j < other.length ? -1 : 0;
}

// The letters of Latin-1 (from U+00C0) and Latin Extended-A (U+0100) without their accents, '*' where none is a letter
const LATIN1_BASE = "AAAAAAACEEEEIIIIDNOOOOO*OUUUUY*saaaaaaaceeeeiiiidnooooo*ouuuuy*y";
const LATIN_A_BASE = "AaAaAaCcCcCcCcDdDdEeEeEeEeEeGgGgGgGgHhHhIiIiIiIiIiIiJjKkkLlLlLlLlLlNnNnNnnNnOoOoOoOoRrRrRrSsSsSsSsTtTtTtUuUuUuUuUuUuWwYyYZzZzZzs";

// The text with the accents taken off its Latin letters ("éclair" is "eclair"), for localeCompare; the text itself when
// it has none
function accentFolded(text: string): string {
    if (isAscii(text)) return text;
    const buffer: char[] = [];
    const len: int = text.length;
    let changed = false;
    let i: int = 0;
    while (i < len) {
        const b0: int = <int>text[i] & 0xFF;
        let code: int = b0;
        let size: int = 1;
        if (b0 >= 0xF0 && i + 3 < len) {
            code = ((b0 & 0x07) << 18) | ((<int>text[i + 1] & 0x3F) << 12) | ((<int>text[i + 2] & 0x3F) << 6) | (<int>text[i + 3] & 0x3F);
            size = 4;
        } else if (b0 >= 0xE0 && i + 2 < len) {
            code = ((b0 & 0x0F) << 12) | ((<int>text[i + 1] & 0x3F) << 6) | (<int>text[i + 2] & 0x3F);
            size = 3;
        } else if (b0 >= 0xC0 && i + 1 < len) {
            code = ((b0 & 0x1F) << 6) | (<int>text[i + 1] & 0x3F);
            size = 2;
        }

        let base: int = 0x2A;
        if (code >= 0xC0 && code < 0x100) {
            base = <int>LATIN1_BASE[code - 0xC0];
        } else if (code >= 0x100 && code < 0x180) {
            base = <int>LATIN_A_BASE[code - 0x100];
        }

        if (base != 0x2A) {
            buffer.push(<char>base);
            changed = true;
        } else {
            for (let j: int = 0; j < size; j++) buffer.push(text[i + j]);
        }

        i += size;
    }

    if (!changed) return text;
    buffer.push(<char>0);
    return <string><Opaque>Ref(buffer[0]) + "";
}

// `code`, a code point, as its UTF-8 bytes
function utf8Push(buffer: char[], code: int): void {
    if (code < 0x80) {
        buffer.push(<char>code);
    } else if (code < 0x800) {
        buffer.push(<char>(0xC0 | (code >> 6)));
        buffer.push(<char>(0x80 | (code & 0x3F)));
    } else if (code < 0x10000) {
        buffer.push(<char>(0xE0 | (code >> 12)));
        buffer.push(<char>(0x80 | ((code >> 6) & 0x3F)));
        buffer.push(<char>(0x80 | (code & 0x3F)));
    } else {
        buffer.push(<char>(0xF0 | (code >> 18)));
        buffer.push(<char>(0x80 | ((code >> 12) & 0x3F)));
        buffer.push(<char>(0x80 | ((code >> 6) & 0x3F)));
        buffer.push(<char>(0x80 | (code & 0x3F)));
    }
}

@final
export class String {

    public constructor(private value: string) {
    }

    // the length of the string it holds, as the string's own (#168: it had none, "can't resolve property 'length'")
    public get length(): int {
        return this.value.length;
    }

    // Strings are UTF-8, so each code is written as its UTF-8 bytes; a UTF-16 surrogate pair
    // (two codes) is one character of four bytes, as `String.fromCharCode(0xD83D, 0xDE00)` is one
    // character in JavaScript. A code is a UTF-16 unit: only its low 16 bits count. A string ends at
    // its first 0, so a 0 code ends the result there.
    public static fromCharCode(...codes: int[]): string {
        // ASCII codes alone, as `String.fromCharCode(97 + i)` is: each is a byte of the text, written into it (#203: every
        // call made an array of the bytes and a copy of it). A 0 ends the text, so it goes the long way
        const count: int = codes.length;
        let plain = count > 0;
        for (let i: int = 0; plain && i < count; i++) {
            const code = codes[i] & 0xFFFF;
            plain = code > 0 && code < 0x80;
        }

        if (plain) {
            const text = "".resize(count);
            for (let i: int = 0; i < count; i++) text[i] = <char>(codes[i] & 0xFFFF);
            return text;
        }

        let buffer: char[] = [];
        for (let i = 0; i < codes.length; i++) {
            let code = codes[i] & 0xFFFF;
            if (code >= 0xD800 && code <= 0xDBFF && i + 1 < codes.length) {
                const low = codes[i + 1] & 0xFFFF;
                if (low >= 0xDC00 && low <= 0xDFFF) {
                    code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00);
                    i++;
                }
            }

            utf8Push(buffer, code);
        }

        buffer.push(<char>0);
        // a copy: buffer goes with this function
        return <string><Opaque>Ref(buffer[0]) + "";
    }

    // Each code point as its UTF-8 bytes (strings are UTF-8): `String.fromCodePoint(0x1F600)` is "😀",
    // one character of four bytes. A code point outside 0 to 0x10FFFF is a RangeError; a lone
    // surrogate (0xD800 to 0xDFFF) is written as is, as JavaScript keeps it. A string ends at its
    // first 0, so a 0 code point ends the result there.
    public static fromCodePoint(...codePoints: int[]): string {
        let buffer: char[] = [];
        for (let i = 0; i < codePoints.length; i++) {
            const code = codePoints[i];
            if (code < 0 || code > 0x10FFFF) {
                throw new RangeError(`Invalid code point ${code}`);
            }

            utf8Push(buffer, code);
        }

        buffer.push(<char>0);
        // a copy: buffer goes with this function
        return <string><Opaque>Ref(buffer[0]) + "";
    }

    public at(index: int) {
        return this.value.at(index);
    }

    public charAt(index: int): string {
        return this.value.charAt(index);
    }

    public charCodeAt(index: int): number {
        return this.value.charCodeAt(index);
    }

    public codePointAt(index: int): number | undefined {
        return this.value.codePointAt(index);
    }

    public concat(...other: string[]): string {
        return this.value.concat(...other);
    }

    public endsWith(end: string, endPosition?: int): boolean {
        return this.value.endsWith(end, endPosition);
    }

    public includes(searchString: string, position?: int): boolean {
        return this.value.includes(searchString, position);
    }

    public indexOf(searchString: string, position?: int): int {
        return this.value.indexOf(searchString, position);
    }

    public isWellFormed(): boolean {
        return this.value.isWellFormed();
    }

    public lastIndexOf(searchString: string, position?: int): int {
        return this.value.lastIndexOf(searchString, position);
    }

    public localeCompare(compareString: string, locale?: string, options?: { sensitivity?: string, numeric?: boolean }): int {
        return this.value.localeCompare(compareString, locale, options);
    }

    public match(expr: RegExp): RegExpMatchArray | null {
        return this.value.match(expr);
    }

    @borrows("this", "expr")
    public matchAll(expr: RegExp): Iterator<RegExpMatchArray> {
        return this.value.matchAll(expr);
    }

    public normalize(form?: string): string {
        return this.value.normalize(form);
    }
    
    public padEnd(targetLength: index, padString?: string): string {
        return this.value.padEnd(targetLength, padString);
    }

    public padStart(targetLength: index, padString?: string): string {
        return this.value.padStart(targetLength, padString);
    }

    public repeat(count: int): string {
        return this.value.repeat(count);
    }

    public replace(pattern: string | RegExp, replacement: string): string {
        return this.value.replace(pattern, replacement);
    }

    public replaceAll(pattern: string | RegExp, replacement: string): string {
        return this.value.replaceAll(pattern, replacement);
    }
    
    public search(regexp: string | RegExp): int {
        return this.value.search(regexp);
    }

    public slice(indexStart?: int, indexEnd?: int): string {
        return this.value.slice(indexStart, indexEnd);
    }

    public split(separator?: string | RegExp, limit?: int): string[] {
        return this.value.split(separator, limit);
    }

    public substr(start: int, length?: int): string {
        return this.value.substr(start, length);
    }

    public substring(indexStart: int, indexEnd?: int): string {
        return this.value.substring(indexStart, indexEnd);
    }

    public startsWith(searchString: string, position?: int) {
        return this.value.startsWith(searchString, position);
    }

    public toLocaleLowerCase(locale?: string): string {
        return this.value.toLocaleLowerCase(locale);
    }

    public toLocaleUpperCase(locale?: string): string {
        return this.value.toLocaleUpperCase(locale);
    }

    public toLowerCase(): string {
        return this.value.toLowerCase();
    }

    public toString(): string {
        return this.value.toString();
    }

    public toUpperCase(): string {
        return this.value.toUpperCase();
    }

    public toWellFormed(): string {
        return this.value.toWellFormed();
    }

    public trim(): string {
        return this.value.trim();
    }

    public trimStart(): string {
        return this.value.trimStart();
    }

    public trimEnd(): string {
        return this.value.trimEnd();
    }

    public valueOf(): string {
        return this.value.valueOf();
    }

    @borrows("this")
    public *[Symbol.iterator]() : Iterator<string> {
        for (const c of this.value) yield <string>c;
    }
    // public [Symbol.iterator]() : ClassIterator<string> {
    //     return new StringIterator(this.value);
    // }
}

// Math.random's generator, xorshift128+ (#213): two words of state and a few shifts, the 53 bits a double's fraction
// holds from each step. It was three calls of the C library's rand(), 45 bits, at three times the cost. The state is
// the program's, not a thread's: two threads that step it at once still get numbers, not each its own sequence.
let __randomState0: u64 = 1;
let __randomState1: u64 = 2;

// (splitmix64, which a seed is spread over both words by)
function __randomMixed(x: u64): u64 {
    let z: u64 = x + 0x9E3779B97F4A7C15;
    z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9;
    z = (z ^ (z >> 27)) * 0x94D049BB133111EB;
    return z ^ (z >> 31);
}

export static class Math {
    /** The mathematical constant e. This is Euler's number, the base of natural logarithms. */
    public E = 2.718281828459045;
    /** The natural logarithm of 10. */
    public LN10 = 2.302585092994046;
    /** The natural logarithm of 2. */
    public LN2 = 0.6931471805599453;
    /** The base-2 logarithm of e. */
    public LOG2E = 1.4426950408889634;
    /** The base-10 logarithm of e. */
    public LOG10E = 0.4342944819032518;
    /** Pi. This is the ratio of the circumference of a circle to its diameter. */
    public PI = 3.141592653589793;
    /** The square root of 0.5, or, equivalently, one divided by the square root of 2. */
    public SQRT1_2 = 0.7071067811865476;
    /** The square root of 2. */
    public SQRT2 = 1.4142135623730951;

    constructor() {
        let ltime: long = 0;
        time(ltime);
        srand(ltime);
        // (the second, and the clock's fraction of it: two programs started in one second differ)
        const seed: u64 = <u64>ltime * 1000003 + <u64>(monotonicMilliseconds() * 1000.0);
        __randomState0 = __randomMixed(seed);
        __randomState1 = __randomMixed(__randomState0);
        if (__randomState0 == 0 && __randomState1 == 0) {
            __randomState1 = 1;
        }
    }

    /**
     * Returns the absolute value of a number (the value without regard to whether it is positive or negative).
     * For example, the absolute value of -5 is the same as the absolute value of 5.
     * @param x A numeric expression for which the absolute value is needed.
     */
    public abs(x: number): number {
        return fabs(x);
    }

    /**
     * Returns the arc cosine (or inverse cosine) of a number.
     * @param x A numeric expression.
     */
    public acos(x: number): number {
        return acos(x);
    }

    /**
     * Returns the inverse hyperbolic cosine of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    acosh(x: number): number {
        return acosh(x);
    }

    /**
     * Returns the arcsine of a number.
     * @param x A numeric expression.
     */
    public asin(x: number): number {
        return asin(x);
    }

    /**
     * Returns the inverse hyperbolic sine of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    asinh(x: number): number {
        return asinh(x);
    }    

    /**
     * Returns the arctangent of a number.
     * @param x A numeric expression for which the arctangent is needed.
     */
    public atan(x: number): number {
        return atan(x);
    }

    /**
     * Returns the angle (in radians) from the X axis to a point.
     * @param y A numeric expression representing the cartesian y-coordinate.
     * @param x A numeric expression representing the cartesian x-coordinate.
     */
    public atan2(y: number, x: number): number {
        return atan2(y, x);
    }

    /**
     * Returns the inverse hyperbolic tangent of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    atanh(x: number): number {
        return atanh(x);
    }

    /**
     * Returns an implementation-dependent approximation to the cube root of number.
     * @param x A numeric expression.
     */
    cbrt(x: number): number {
        return cbrt(x);
    }    

    /**
     * Returns the smallest integer greater than or equal to its numeric argument.
     * @param x A numeric expression.
     */
    public ceil(x: number): number {
        return ceil(x);
    }

    /**
     * Returns the number of leading zero bits in the 32-bit binary representation of a number.
     * @param x A numeric expression.
     */
    clz32(x: number): number {
        if (x == 0) return 32;
    
        let count = 0;
        for (let i = 31; i >= 0; i--) {
            if ((x >> i) & 1) break;
            count++;
        }
        
        return count;
    }
     
    /**
     * Returns the cosine of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    public cos(x: number): number {
        return cos(x);
    }

    /**
     * Returns the hyperbolic cosine of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    cosh(x: number): number {
        return cosh(x);
    }

    /**
     * Returns e (the base of natural logarithms) raised to a power.
     * @param x A numeric expression representing the power of e.
     */
    public exp(x: number): number {
        return exp(x);
    }

    /**
     * Returns the result of (e^x - 1), which is an implementation-dependent approximation to
     * subtracting 1 from the exponential function of x (e raised to the power of x, where e
     * is the base of the natural logarithms).
     * @param x A numeric expression.
     */
    expm1(x: number): number {
        return expm1(x);
    }    

    /**
     * Returns the greatest integer less than or equal to its numeric argument.
     * @param x A numeric expression.
     */
    public floor(x: number): number {
        return floor(x);
    }
    
    /**
     * Returns the nearest single precision float representation of a number.
     * @param x A numeric expression.
     */
    fround(x: number): number {
        return <f32>x;
    }

    /**
     * Returns the nearest half precision float representation of a number.
     * @param x A numeric expression.
     */
    f16round(x: number): number {
        return __Float16.decode(__Float16.encode(x));
    }

    /**
     * Returns the square root of the sum of squares of its arguments.
     * @param values Values to compute the square root for.
     *     If no arguments are passed, the result is +0.
     *     If there is only one argument, the result is the absolute value.
     *     If any argument is +Infinity or -Infinity, the result is +Infinity.
     *     If any argument is NaN, the result is NaN.
     *     If all arguments are either +0 or −0, the result is +0.
     */
    hypot(...values: number[]): number {
        let sum = 0.0;
        for (const v of values) sum += v * v;
        return sqrt(sum);
    }    

    /**
     * Returns the result of 32-bit multiplication of two numbers.
     * @param x First number
     * @param y Second number
     */
    imul(x: number, y: number): number {
        return <i32>x * <i32>y;
    }    

    /**
     * Returns the natural logarithm (base e) of a number.
     * @param x A numeric expression.
     */
    public log(x: number): number {
        return log(x);
    }

    /**
     * Returns the base 10 logarithm of a number.
     * @param x A numeric expression.
     */
    log10(x: number): number {
        return log10(x);
    }    

    /**
     * Returns the natural logarithm of 1 + x.
     * @param x A numeric expression.
     */
    log1p(x: number): number {
        return log1p(x);
    }

    /**
     * Returns the base 2 logarithm of a number.
     * @param x A numeric expression.
     */
    log2(x: number): number {
        return log2(x);
    }

    /**
     * Returns the larger of a set of supplied numeric expressions.
     * @param values Numeric expressions to be evaluated.
     */
    public max(...values: number[]): number {
        // -Infinity, not Number.MIN_VALUE: that is the smallest positive number, so the maximum of
        // negative numbers came out as it. With no arguments the result is -Infinity, and any NaN
        // makes it NaN.
        // +0 is larger than -0 here, which `>` does not tell apart: Math.max(-0, 0) is 0 in either
        // order (1 / -0 is -Infinity)
        let m = Number.NEGATIVE_INFINITY;
        for (const v of values) {
            if (isNaN(v)) return Number.NaN;
            if (v > m || (v == 0 && m == 0 && 1 / m < 0)) m = v;
        }

        return m;
    }

    /**
     * Returns the smaller of a set of supplied numeric expressions.
     * @param values Numeric expressions to be evaluated.
     */
    public min(...values: number[]): number {
        // +Infinity, not Number.MAX_VALUE, so that Math.min() and Math.min(Infinity) are Infinity
        // -0 is smaller than +0 here, which `<` does not tell apart: Math.min(0, -0) is -0 in either
        // order
        let m = Number.POSITIVE_INFINITY;
        for (const v of values) {
            if (isNaN(v)) return Number.NaN;
            if (v < m || (v == 0 && m == 0 && 1 / v < 0)) m = v;
        }

        return m;
    }

    /**
     * Returns the value of a base expression taken to a specified power.
     * @param x The base value of the expression.
     * @param y The exponent value of the expression.
     */
    public pow(x: number, y: number): number {
        return pow(x, y);
    }

    /** Returns a pseudorandom number between 0 and 1. */
    public random(): number {
        // the top 53 bits of a step's sum over 2^53: never 1, as in JavaScript
        let s1: u64 = __randomState0;
        const s0: u64 = __randomState1;
        __randomState0 = s0;
        s1 = s1 ^ (s1 << 23);
        s1 = s1 ^ (s1 >> 17) ^ s0 ^ (s0 >> 26);
        __randomState1 = s1;
        return <number>((s1 + s0) >> 11) / 9007199254740992.0;
    }

    /**
     * Returns a supplied numeric expression rounded to the nearest integer.
     * @param x The value to be rounded to the nearest integer.
     */
    public round(x: number): number {
        // a half goes up, as JavaScript rounds it (Math.round(-2.5) is -2); C's round takes it away from zero (-3).
        // Between -0.5 and 0 the result is -0. NaN and the infinities are themselves (x - r is NaN).
        const r = floor(x);
        const rounded = x - r >= 0.5 ? r + 1 : r;
        return rounded == 0 && x < 0 ? -0.0 : rounded;
    }

    /**
     * Returns the sign of the x, indicating whether x is positive, negative or zero.
     * @param x The numeric expression to test
     */
    sign(x: number): number {
        // (0, -0 and NaN are themselves)
        return x > 0 ? 1.0 : (x < 0 ? -1.0 : x);
    }

    /**
     * Returns the sine of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    public sin(x: number): number {
        return sin(x);
    }

    /**
     * Returns the hyperbolic sine of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    sinh(x: number): number {
        return sinh(x);
    }    

    /**
     * Returns the square root of a number.
     * @param x A numeric expression.
     */
    public sqrt(x: number): number {
        return sqrt(x);
    }

    /**
     * Returns the tangent of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    public tan(x: number): number {
        return tan(x);
    }

    /**
     * Returns the hyperbolic tangent of a number.
     * @param x A numeric expression that contains an angle measured in radians.
     */
    tanh(x: number): number {
        return tanh(x);
    }    

    /**
     * Returns the integral part of the a numeric expression, x, removing any fractional digits.
     * If x is already an integer, the result is x.
     * @param x A numeric expression.
     */
    trunc(x: number): number {
        return trunc(x);
    }    
}

enum States {
    HasMaxByteLength = 1,
    NonResizable = 2,
    Detached = 4,
    View = 8,
}

// An index of slice(): from the end when negative, then within [0, length]; NaN is 0
function __clampByteIndex(value: number, length: int): int {
    if (value != value) return 0;
    const whole = value < 0 ? Math.ceil(value) : Math.floor(value);
    if (whole < 0) {
        const fromEnd = whole + length;
        return fromEnd < 0 ? 0 : <int>fromEnd;
    }

    return whole > length ? length : <int>whole;
}

@final
export class ArrayBuffer {
    private arrayOfView: char[];
    private states: States;
    public maxByteLength: int;

    public constructor(length: int, options?: { maxByteLength?: int }) {
        if (length < 0) {
            throw new RangeError("Invalid array buffer length");
        }

        // resizable only when given a maxByteLength, as in JavaScript
        if (options != undefined && options.maxByteLength != undefined) {
            if (options.maxByteLength < length) {
                throw new RangeError("Invalid array buffer max length");
            }

            this.maxByteLength = options.maxByteLength;
            this.states |= States.HasMaxByteLength;
        } else {
            this.maxByteLength = length;
            this.states |= States.NonResizable;
        }

        // always an array, empty for no bytes and once detached: never null
        let buffer : char[] = [];
        if (length > 0) {
            buffer.length = length;
        }

        this.arrayOfView = buffer;
    }

    public get resizable() {
        return (this.states & States.NonResizable) != States.NonResizable;
    }

    public get detached() {
        return (this.states & States.Detached) == States.Detached;
    }

    // 0 once detached
    public get byteLength(): int {
        return this.arrayOfView.length;
    }

    public static isView(arrayBuffer: ArrayBuffer) {
        return (arrayBuffer.states & States.View) == States.View;
    }

    public resize(newLength: int) {
        this.expectAttached();
        if (!this.resizable) {
            throw new TypeError("ArrayBuffer is not resizable");
        }

        if (newLength < 0 || newLength > this.maxByteLength) {
            throw new RangeError("Invalid array buffer length");
        }

        // the bytes past the old length are 0, as in JavaScript: setting the length alone keeps
        // what a shrink left there
        const oldLength = this.arrayOfView.length;
        this.arrayOfView.length = newLength;
        for (let i = oldLength; i < newLength; i++) {
            this.arrayOfView[i] = <char>0;
        }
    }

    // (numbers, not ints: an index past int's range, `slice(0x100000000)`, is past the end, not 0, TypeScriptCompiler#1909)
    public slice(from: number = 0, until: number = this.arrayOfView.length) {
        this.expectAttached();
        const start = __clampByteIndex(from, this.arrayOfView.length);
        let end = __clampByteIndex(until, this.arrayOfView.length);
        if (start >= end) end = start; 

        const newArrayBuffer = new ArrayBuffer(0);
        newArrayBuffer.states = (this.states & ~States.HasMaxByteLength) | States.NonResizable;
        newArrayBuffer.arrayOfView = this.copyOf(start, end);
        newArrayBuffer.maxByteLength = end - start;
        return newArrayBuffer;
    }

    // the bytes in a buffer of newByteLength, its own length by default: cut short, or 0 past it
    public transfer(newByteLength?: int) {
        this.expectAttached();
        const length = newByteLength == undefined ? this.arrayOfView.length : newByteLength;
        if (length < 0 || (this.resizable && length > this.maxByteLength)) {
            throw new RangeError("Invalid array buffer length");
        }

        const newArrayBuffer = new ArrayBuffer(0);
        newArrayBuffer.states = this.states;
        newArrayBuffer.maxByteLength = this.resizable ? this.maxByteLength : length;
        const kept = length < this.arrayOfView.length ? length : this.arrayOfView.length;
        const bytes = this.copyOf(0, kept);
        bytes.length = length;
        for (let i = kept; i < length; i++) {
            bytes[i] = <char>0;
        }

        newArrayBuffer.arrayOfView = bytes;

        this.detach();
        return newArrayBuffer;
    }

    public transferToFixedLength(newByteLength?: int) {
        const newArrayBuffer = this.transfer(newByteLength);
        newArrayBuffer.states |= States.NonResizable;
        newArrayBuffer.maxByteLength = newArrayBuffer.arrayOfView.length;
        return newArrayBuffer;
    }

    // for DataView: the bytes themselves
    @lends("this")
    public __bytes(): char[] {
        return this.arrayOfView;
    }

    // the assignment releases the bytes under rc and own, and leaves them to the collector under gc
    [Symbol.dispose]() {
        if (!this.detached) {
            this.arrayOfView = [];
        }
    }

    // The bytes [start, end) in an array of their own. A slice is a copy, as in JavaScript, and a
    // transfer copies too: the bytes cannot move out of the field into another object under
    // -mm=own, where a read of a field only borrows it.
    private copyOf(start: int, end: int): char[] {
        let copy: char[] = [];
        copy.length = end - start;
        for (let i = start; i < end; i++) {
            copy[i - start] = this.arrayOfView[i];
        }

        return copy;
    }

    // as in JavaScript: a detached buffer has no bytes to read, resize or hand on
    private expectAttached() {
        if (this.detached) {
            throw new TypeError("ArrayBuffer is detached");
        }
    }

    private detach() {
        this.states |= States.Detached;
        this.arrayOfView = [];
    }
}

// A block of bytes that threads share, as in JavaScript. A growable one takes all maxByteLength bytes
// up front, so grow() never moves them while another thread reads: it only says more of them are in
// use. Nothing here is atomic: threads that write the same bytes order their writes themselves (a
// TypedArray cannot view these bytes, so Atomics cannot reach them).
@final
export class SharedArrayBuffer {
    private bytes: char[];
    private length: int;
    private capacity: int;
    private canGrow: boolean;

    public constructor(length: int, options?: { maxByteLength?: int }) {
        if (length < 0) {
            throw new RangeError("Invalid array buffer length");
        }

        let capacity = length;
        let canGrow = false;
        if (options != undefined && options.maxByteLength != undefined) {
            capacity = options.maxByteLength;
            canGrow = true;
            if (capacity < length) {
                throw new RangeError("Invalid array buffer max length");
            }
        }

        let bytes: char[] = [];
        if (capacity > 0) {
            bytes.length = capacity;
        }

        this.bytes = bytes;
        this.length = length;
        this.capacity = capacity;
        this.canGrow = canGrow;
    }

    public get byteLength(): int {
        return this.length;
    }

    public get growable(): boolean {
        return this.canGrow;
    }

    public get maxByteLength(): int {
        return this.capacity;
    }

    // the bytes past the old length are 0: they were never written
    public grow(newLength: int): void {
        if (!this.canGrow) {
            throw new TypeError("SharedArrayBuffer is not growable");
        }

        if (newLength < this.length || newLength > this.capacity) {
            throw new RangeError("Invalid array buffer length");
        }

        this.length = newLength;
    }

    // a copy of the bytes [start, end), in a SharedArrayBuffer of its own that does not grow
    public slice(start = 0, end = this.length): SharedArrayBuffer {
        const from = SharedArrayBuffer.clamp(start, this.length);
        const until = SharedArrayBuffer.clamp(end, this.length);
        const count = until > from ? until - from : 0;
        const copy = new SharedArrayBuffer(count);
        for (let i = 0; i < count; i++) {
            copy.bytes[i] = this.bytes[from + i];
        }

        return copy;
    }

    // for DataView: the bytes themselves, of which the first byteLength are in use
    @lends("this")
    public __bytes(): char[] {
        return this.bytes;
    }

    // a relative index, as JavaScript takes one: a negative one counts from the end
    private static clamp(index: int, length: int): int {
        if (index < 0) {
            index = index + length;
            return index < 0 ? 0 : index;
        }

        return index > length ? length : index;
    }
}

// A view that reads and writes numbers of any width at any byte offset of an ArrayBuffer or a
// SharedArrayBuffer, big-endian unless littleEndian is true, as in JavaScript. An offset past the
// view's end is a RangeError, and a detached ArrayBuffer a TypeError. Made without a byteLength over
// a buffer that can resize or grow, the view follows the buffer's length.
@final
export class DataView {
    private source: ArrayBuffer | SharedArrayBuffer;
    private offset: int;
    private fixedLength: int;
    private tracksLength: boolean;

    // One constructor of a union, not two: lib.d.ts cannot declare an overloaded one. The view keeps
    // the buffer: under -mm=own its caller gives the buffer up, and reaches it through `buffer`.
    @keeps("buffer")
    public constructor(buffer: ArrayBuffer | SharedArrayBuffer, byteOffset = 0, byteLength?: int) {
        if (buffer instanceof ArrayBuffer) {
            if (buffer.detached) {
                throw new TypeError("ArrayBuffer is detached");
            }

            this.init(buffer.byteLength, buffer.resizable, byteOffset, byteLength);
        } else {
            this.init(buffer.byteLength, buffer.growable, byteOffset, byteLength);
        }

        // stored once, after it is measured: under -mm=own the store moves it
        this.source = buffer;
    }

    @lends("this")
    public get buffer(): ArrayBuffer | SharedArrayBuffer {
        return this.source;
    }

    public get byteOffset(): int {
        this.bufferLength();
        return this.offset;
    }

    public get byteLength(): int {
        const bufferLength = this.bufferLength();
        if (this.tracksLength) {
            return bufferLength - this.offset;
        }

        if (this.offset + this.fixedLength > bufferLength) {
            throw new TypeError("DataView is out of bounds");
        }

        return this.fixedLength;
    }

    public getInt8(byteOffset: int): number {
        return <s8><u8>this.read(byteOffset, 1, false);
    }

    public getUint8(byteOffset: int): number {
        return <u8>this.read(byteOffset, 1, false);
    }

    public getInt16(byteOffset: int, littleEndian = false): number {
        return <s16><u16>this.read(byteOffset, 2, littleEndian);
    }

    public getUint16(byteOffset: int, littleEndian = false): number {
        return <u16>this.read(byteOffset, 2, littleEndian);
    }

    public getInt32(byteOffset: int, littleEndian = false): number {
        return <s32><u32>this.read(byteOffset, 4, littleEndian);
    }

    public getUint32(byteOffset: int, littleEndian = false): number {
        return <u32>this.read(byteOffset, 4, littleEndian);
    }

    public getFloat16(byteOffset: int, littleEndian = false): number {
        return __Float16.decode(<u16>this.read(byteOffset, 2, littleEndian));
    }

    public getFloat32(byteOffset: int, littleEndian = false): number {
        return DataView.f32Of(this.read(byteOffset, 4, littleEndian));
    }

    public getFloat64(byteOffset: int, littleEndian = false): number {
        return DataView.f64Of(this.read(byteOffset, 8, littleEndian));
    }

    public getBigInt64(byteOffset: int, littleEndian = false): bigint {
        return <s64>this.read(byteOffset, 8, littleEndian);
    }

    // a bigint here is 64 bits and signed: a value of 2^63 or more comes out negative
    public getBigUint64(byteOffset: int, littleEndian = false): bigint {
        return <s64>this.read(byteOffset, 8, littleEndian);
    }

    public setInt8(byteOffset: int, value: number): void {
        this.write(byteOffset, 1, DataView.wrap(value), false);
    }

    public setUint8(byteOffset: int, value: number): void {
        this.write(byteOffset, 1, DataView.wrap(value), false);
    }

    public setInt16(byteOffset: int, value: number, littleEndian = false): void {
        this.write(byteOffset, 2, DataView.wrap(value), littleEndian);
    }

    public setUint16(byteOffset: int, value: number, littleEndian = false): void {
        this.write(byteOffset, 2, DataView.wrap(value), littleEndian);
    }

    public setInt32(byteOffset: int, value: number, littleEndian = false): void {
        this.write(byteOffset, 4, DataView.wrap(value), littleEndian);
    }

    public setUint32(byteOffset: int, value: number, littleEndian = false): void {
        this.write(byteOffset, 4, DataView.wrap(value), littleEndian);
    }

    public setFloat16(byteOffset: int, value: number, littleEndian = false): void {
        this.write(byteOffset, 2, __Float16.encode(value), littleEndian);
    }

    public setFloat32(byteOffset: int, value: number, littleEndian = false): void {
        this.write(byteOffset, 4, DataView.f32Bits(value), littleEndian);
    }

    public setFloat64(byteOffset: int, value: number, littleEndian = false): void {
        this.write(byteOffset, 8, DataView.f64Bits(value), littleEndian);
    }

    public setBigInt64(byteOffset: int, value: bigint, littleEndian = false): void {
        this.write(byteOffset, 8, <u64><s64>value, littleEndian);
    }

    public setBigUint64(byteOffset: int, value: bigint, littleEndian = false): void {
        this.write(byteOffset, 8, <u64><s64>value, littleEndian);
    }

    private init(bufferLength: int, followsBuffer: boolean, byteOffset: int, byteLength?: int) {
        if (byteOffset < 0 || byteOffset > bufferLength) {
            throw new RangeError("Start offset is outside the bounds of the buffer");
        }

        this.offset = byteOffset;
        if (byteLength == undefined) {
            this.fixedLength = bufferLength - byteOffset;
            this.tracksLength = followsBuffer;
        } else {
            if (byteLength < 0 || byteOffset + byteLength > bufferLength) {
                throw new RangeError("Invalid DataView length");
            }

            this.fixedLength = byteLength;
            this.tracksLength = false;
        }
    }

    // the buffer's length now: a resizable ArrayBuffer may have shrunk under the view
    private bufferLength(): int {
        const source = this.source;
        if (source instanceof ArrayBuffer) {
            if (source.detached) {
                throw new TypeError("ArrayBuffer is detached");
            }

            return source.byteLength;
        }

        return source.byteLength;
    }

    @lends("this")
    private bytes(): char[] {
        const source = this.source;
        if (source instanceof ArrayBuffer) {
            return source.__bytes();
        }

        return source.__bytes();
    }

    private check(byteOffset: int, size: int): void {
        const length = this.byteLength;
        if (byteOffset < 0 || byteOffset + size > length) {
            throw new RangeError("Offset is outside the bounds of the DataView");
        }
    }

    // `size` bytes at `byteOffset`, as one unsigned integer
    private read(byteOffset: int, size: int, littleEndian: boolean): u64 {
        this.check(byteOffset, size);
        const bytes = this.bytes();
        const at = this.offset + byteOffset;
        let value: u64 = 0;
        for (let i = 0; i < size; i++) {
            const b = <u64><u8>bytes[littleEndian ? at + size - 1 - i : at + i];
            value = (value << 8) | b;
        }

        return value;
    }

    private write(byteOffset: int, size: int, value: u64, littleEndian: boolean): void {
        this.check(byteOffset, size);
        const bytes = this.bytes();
        const at = this.offset + byteOffset;
        for (let i = 0; i < size; i++) {
            const b = <char><u8>(value & 0xFF);
            bytes[littleEndian ? at + i : at + size - 1 - i] = b;
            value = value >> 8;
        }
    }

    // a number as an integer of the element's width, as JavaScript's ToInt32 and its kin wrap it:
    // NaN and the infinities are 0
    private static wrap(value: number): u64 {
        if (!isFinite(value)) {
            return 0;
        }

        const whole = Math.trunc(value);
        if (whole < 0) {
            return <u64><s64>whole;
        }

        return <u64>whole;
    }

    private static f32Of(bits: u64): number {
        let b: u32 = <u32>bits;
        let value: f32 = 0;
        memcpy(<Opaque>Ref(value), <Opaque>Ref(b), 4);
        return value;
    }

    private static f32Bits(x: number): u64 {
        let value: f32 = x;
        let b: u32 = 0;
        memcpy(<Opaque>Ref(b), <Opaque>Ref(value), 4);
        return b;
    }

    private static f64Of(bits: u64): number {
        let b: u64 = bits;
        let value: f64 = 0;
        memcpy(<Opaque>Ref(value), <Opaque>Ref(b), 8);
        return value;
    }

    private static f64Bits(x: number): u64 {
        let value: f64 = x;
        let b: u64 = 0;
        memcpy(<Opaque>Ref(b), <Opaque>Ref(value), 8);
        return b;
    }
}

// URL and URLSearchParams (TypeScriptCompiler#2181). A query's name and value, as a form writes them: `+` is a space
function formEncode(text: string): string {
    return uriEncode(text, URI_FORM_LOW, URI_FORM_HIGH).replaceAll("%20", "+");
}

// (what is not %XX stays as it is: here that is no error)
function formDecode(text: string): string {
    const spaced = text.replaceAll("+", " ");
    try {
        return uriDecode(spaced, 0, 0);
    } catch (e) {
        return spaced;
    }
}

@final
export class URLSearchParams {
    private _names: string[];
    private _values: string[];
    // (how many changes there were: a URL's query is written again after one)
    __version: int = 0;

    // (`any`: with a dictionary type here, as lib.d.ts has it, every program made that dictionary)
    constructor(init?: any) {
        this._names = [];
        this._values = [];
        if (typeof init == "string") {
            let query = <string>init;
            if (query.startsWith("?")) query = query.substring(1);
            for (const part of query.split("&")) {
                if (part == "") continue;
                const sep = part.indexOf("=");
                this._names.push(formDecode(sep < 0 ? part : part.substring(0, sep)));
                this._values.push(sep < 0 ? "" : formDecode(part.substring(sep + 1)));
            }
        } else if (init !== undefined) {
            this.addAll(init);
        }
    }

    private addAll(given: any): void {
        if (__MEMORY_MODEL__ == "own") {
            // an `any` is not read by its keys under -mm=own: pairs, rows of strings (`[["a", "b"]]` boxed is those) or a dictionary
            if (Array.isArray(given)) {
                let arePairs = true;
                try {
                    for (const [k, v] of <[string, string][]>given) this.append(k + "", v + "");
                } catch (e) {
                    arePairs = false;
                }

                if (!arePairs) {
                    for (const row of <string[][]>given) this.append(row[0] + "", row[1] + "");
                }
            } else {
                const named = <{ [key: string]: string }>given;
                for (const k in named) this.append(k + "", named[k] + "");
            }
        } else if (Array.isArray(given)) {
            const pairs: any = given;
            for (let i = 0; i < pairs.length; i++) this.append(pairs[i][0] + "", pairs[i][1] + "");
        } else {
            const named: any = given;
            for (const k in named) this.append(k + "", named[k] + "");
        }
    }

    get size(): number {
        return this._names.length;
    }

    append(name: string, value: string): void {
        this._names.push(name);
        this._values.push(value);
        this.__version++;
    }

    delete(name: string, value?: string): void {
        this.keepOnly(name, value, -1);
    }

    get(name: string): string | null {
        const i = this._names.indexOf(name);
        if (i < 0) return null;
        return this._values[i];
    }

    getAll(name: string): string[] {
        const found: string[] = [];
        for (let i = 0; i < this._names.length; i++) {
            if (this._names[i] == name) found.push(this._values[i]);
        }

        return found;
    }

    has(name: string, value?: string): boolean {
        for (let i = 0; i < this._names.length; i++) {
            if (this._names[i] == name && (value === undefined || this._values[i] == value)) return true;
        }

        return false;
    }

    set(name: string, value: string): void {
        const i = this._names.indexOf(name);
        if (i < 0) {
            this.append(name, value);
            return;
        }

        this.keepOnly(name, undefined, i);
        this._values[i] = value;
    }

    sort(): void {
        // (a stable one: those of one name stay in their order)
        for (let i = 1; i < this._names.length; i++) {
            for (let j = i; j > 0 && this._names[j - 1] > this._names[j]; j--) {
                const name = this._names[j] + "";
                const value = this._values[j] + "";
                this._names[j] = this._names[j - 1] + "";
                this._values[j] = this._values[j - 1] + "";
                this._names[j - 1] = name;
                this._values[j - 1] = value;
            }
        }

        this.__version++;
    }

    forEach(callback: (value: string, name: string) => void): void {
        for (let i = 0; i < this._names.length; i++) {
            callback(this._values[i] + "", this._names[i] + "");
        }
    }

    @borrows("this")
    *keys(): Iterator<string> {
        for (let i = 0; i < this._names.length; i++) yield this._names[i] + "";
    }

    @borrows("this")
    *values(): Iterator<string> {
        for (let i = 0; i < this._values.length; i++) yield this._values[i] + "";
    }

    @borrows("this")
    *entries(): Iterator<[string, string]> {
        for (let i = 0; i < this._names.length; i++) yield [this._names[i] + "", this._values[i] + ""];
    }

    @borrows("this")
    *[Symbol.iterator](): Iterator<[string, string]> {
        for (let i = 0; i < this._names.length; i++) yield [this._names[i] + "", this._values[i] + ""];
    }

    toString(): string {
        let text = "";
        for (let i = 0; i < this._names.length; i++) {
            if (i > 0) text += "&";
            text += formEncode(this._names[i]) + "=" + formEncode(this._values[i]);
        }

        return text;
    }

    // drops those of `name` (and of `value`, when there is one) but the one at `kept`
    private keepOnly(name: string, value: string | undefined, kept: int): void {
        const names: string[] = [];
        const values: string[] = [];
        for (let i = 0; i < this._names.length; i++) {
            if (i != kept && this._names[i] == name && (value === undefined || this._values[i] == value)) continue;
            names.push(this._names[i] + "");
            values.push(this._values[i] + "");
        }

        this._names = names;
        this._values = values;
        this.__version++;
    }
}

function defaultPort(protocol: string): string {
    switch (protocol) {
        case "http:":
        case "ws:": return "80";
        case "https:":
        case "wss:": return "443";
        case "ftp:": return "21";
    }

    return "";
}

// the path without its `.` and `..`
function resolvedPath(path: string): string {
    const parts = path.split("/");
    const kept: string[] = [];
    for (let i = 1; i < parts.length; i++) {
        const last = i == parts.length - 1;
        if (parts[i] == "..") {
            if (kept.length > 0) kept.pop();
            if (last) kept.push("");
        } else if (parts[i] == ".") {
            if (last) kept.push("");
        } else {
            kept.push(uriEncode(parts[i], URI_PATH_LOW, URI_PATH_HIGH));
        }
    }

    // (join takes no separator here)
    let text = "";
    for (let i = 0; i < kept.length; i++) text += "/" + kept[i];
    return text;
}

// the length of the scheme a URL starts with, its `:` counted; 0 of a text without one
function schemeLength(url: string): int {
    for (let i: int = 0; i < url.length; i++) {
        const c = url[i];
        if (c == ':') return i > 0 ? i + 1 : 0;
        const letter = c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z';
        if (!letter && (i == 0 || !(c >= '0' && c <= '9' || c == '+' || c == '-' || c == '.'))) return 0;
    }

    return 0;
}

// (its parts are read; hash, pathname and the others may be assigned too, but are not checked or encoded then)
@final
export class URL {
    protocol = "";
    username = "";
    password = "";
    hostname = "";
    port = "";
    pathname = "";
    hash = "";
    searchParams: URLSearchParams;

    private query = "";
    private queryVersion: int = 0;
    private hasHost = false;

    constructor(url: string, base?: string) {
        let rest = url.trim();
        let scheme = schemeLength(rest);
        if (scheme == 0) {
            if (base === undefined) throw new TypeError("Invalid URL");
            const from = new URL(base);
            if (!from.hasHost) throw new TypeError("Invalid URL");
            if (rest.startsWith("//")) {
                rest = from.protocol + rest;
            } else {
                const path = from.pathname + "";
                const asked = from.search;
                const site = from.site();
                if (rest.startsWith("/")) rest = site + rest;
                else if (rest.startsWith("?")) rest = site + path + rest;
                else if (rest.startsWith("#") || rest == "") rest = site + path + asked + rest;
                else rest = site + path.substring(0, path.lastIndexOf("/") + 1) + rest;
            }

            scheme = schemeLength(rest);
        }

        this.protocol = rest.substring(0, scheme).toLowerCase();
        rest = rest.substring(scheme);

        const mark = rest.indexOf("#");
        if (mark >= 0) {
            const fragment = rest.substring(mark + 1);
            this.hash = fragment == "" ? "" : "#" + uriEncode(fragment, URI_FRAGMENT_LOW, URI_FRAGMENT_HIGH);
            rest = rest.substring(0, mark);
        }

        const question = rest.indexOf("?");
        if (question >= 0) {
            const asks = rest.substring(question + 1);
            this.query = asks == "" ? "" : "?" + uriEncode(asks, URI_QUERY_LOW, URI_QUERY_HIGH);
            rest = rest.substring(0, question);
        }

        this.searchParams = new URLSearchParams(this.query + "");

        const ordinary = defaultPort(this.protocol);
        if (rest.startsWith("//")) {
            this.hasHost = true;
            rest = rest.substring(2);
            const slash = rest.indexOf("/");
            let authority = slash < 0 ? rest + "" : rest.substring(0, slash);
            const path = slash < 0 ? "" : rest.substring(slash);
            const at = authority.lastIndexOf("@");
            if (at >= 0) {
                const user = authority.substring(0, at);
                const colon = user.indexOf(":");
                this.username = colon < 0 ? user + "" : user.substring(0, colon);
                if (colon >= 0) this.password = user.substring(colon + 1);
                authority = authority.substring(at + 1);
            }

            const portAt = authority.lastIndexOf(":");
            if (portAt > authority.lastIndexOf("]")) {
                const digits = authority.substring(portAt + 1);
                let value = 0;
                for (let i = 0; i < digits.length; i++) {
                    const digit = digits.charCodeAt(i) - 48;
                    if (digit < 0 || digit > 9) throw new TypeError("Invalid URL");
                    value = value * 10 + digit;
                }

                if (value > 65535) throw new TypeError("Invalid URL");
                const number = digits == "" ? "" : `${value}`;
                this.port = number == ordinary ? "" : number;
                authority = authority.substring(0, portAt);
            }

            this.hostname = authority.toLowerCase();
            if (ordinary != "" && (this.hostname == "" || this.hostname.includes(" "))) throw new TypeError("Invalid URL");
            this.pathname = path != "" ? resolvedPath(path) : ordinary != "" || this.protocol == "file:" ? "/" : "";
        } else if (ordinary != "") {
            throw new TypeError("Invalid URL");
        } else {
            this.pathname = rest;
        }
    }

    static canParse(url: string, base?: string): boolean {
        try {
            const made = new URL(url, base);
            return made.protocol != "";
        } catch (e) {
            return false;
        }
    }

    get host(): string {
        return this.port == "" ? this.hostname + "" : this.hostname + ":" + this.port;
    }

    get origin(): string {
        return defaultPort(this.protocol) == "" ? "null" : this.protocol + "//" + this.host;
    }

    get search(): string {
        if (this.searchParams.__version == this.queryVersion) return this.query + "";
        const text = this.searchParams.toString();
        return text == "" ? "" : "?" + text;
    }

    get href(): string {
        return this.site() + this.pathname + this.search + this.hash;
    }

    toString(): string {
        return this.href;
    }

    toJSON(): string {
        return this.href;
    }

    // what is before the path
    private site(): string {
        const user = this.username == "" && this.password == "" ? ""
            : this.password == "" ? this.username + "@" : this.username + ":" + this.password + "@";
        return this.hasHost ? this.protocol + "//" + user + this.host : this.protocol + "";
    }
}

@final
export class Headers {
    private names: string[];
    private values: string[];

    constructor(init?: [string, string][]) {
        this.names = [];
        this.values = [];

        if (init != undefined) {
            // copies: set may overwrite an element of this.values, and under -mm=own a call that
            // may destroy anything cannot be lent the caller's strings
            for (const [k, v] of init) this.set(k + "", v + "");
        }
    }

    static parse(rawHeaders: string): Headers {
        const headers = new Headers();
        const lines = rawHeaders.split("\r\n");
        for (let i = 0; i < lines.length; i++) {
            let line = lines[i];
            if (line == "") continue;
            const sep = line.indexOf(":");
            if (sep == -1) continue;
            let name = line.substring(0, sep);
            let value = line.substring(sep + 1);
            headers.set(name, value.trim());
        }

        return headers;
    }

    append(name: string, value: string) {
        const key = this.key(name);
        const i = this.indexOf(key);
        if (i != -1) {
            this.values[i] = this.values[i] + ", " + value;
        } else {
            this.names.push(key);
            this.values.push(value);
        }
    }

    set(name: string, value: string) {
        const key = this.key(name);
        const i = this.indexOf(key);
        if (i != -1) {
            this.values[i] = value;
        } else {
            this.names.push(key);
            this.values.push(value);
        }
    }

    // the value, or null when there is no such header, as in JavaScript
    get(name: string): string | null {
        const i = this.indexOf(this.key(name));
        if (i == -1) {
            return null;
        }

        return this.values[i];
    }

    has(name: string): boolean {
        return this.indexOf(this.key(name)) != -1;
    }

    delete(name: string) {
        const i = this.indexOf(this.key(name));
        if (i == -1) return;

        let newNames: string[] = [];
        let newValues: string[] = [];
        for (let j = 0; j < this.names.length; j++) {
            if (j == i) continue;
            newNames.push(this.names[j]);
            newValues.push(this.values[j]);
        }

        this.names = newNames;
        this.values = newValues;
    }

    toRawString(): string {
        let result = "";
        for (let i = 0; i < this.names.length; i++) {
            // it would be two headers, or the end of them
            if (this.names[i].includes("\r") || this.names[i].includes("\n") || this.values[i].includes("\r") || this.values[i].includes("\n")) {
                throw new TypeError("A header has a line break in it");
            }

            result += this.names[i] + ": " + this.values[i] + "\r\n";
        }

        return result;
    }

    // The private methods come last: lib.d.ts declares only the public ones, and a program finds a
    // method by its place among them. With these two before `append`, every call from a program
    // ran a method two places before the one it named.
    private key(name: string): string {
        return name.toLowerCase();
    }

    private indexOf(key: string): int {
        for (let i = 0; i < this.names.length; i++) {
            if (this.names[i] == key) return i;
        }

        return -1;
    }
}

const JSON_NULL = 0;
const JSON_BOOLEAN = 1;
const JSON_NUMBER = 2;
const JSON_STRING = 3;
const JSON_ARRAY = 4;
const JSON_OBJECT = 5;
// A parser and a writer that recurse: past this a deep input would run off the native stack.
const JSON_MAX_DEPTH = 512;
// An object with this many members or more finds a member by its name through a table.
const JSON_INDEX_FROM = 16;

function jsonHexDigit(digit: int): char {
    if (digit < 10) {
        return <char>(0x30 + digit);
    }

    return <char>(0x61 + digit - 10);
}

// The writer kept for the next text: one made anew for each was most of the time of a small one. Who takes it says so
// first; for a second one at the same time - another thread, a toJSON() that writes a text itself - it is taken, and
// one of its own is made (not under -mm=own, where what a variable of the program owns is not lent out like this)
let __jsonWriterTaken: int = 0;
let __jsonWriter: __JsonText | null = null;
// a longer buffer is not kept
const JSON_KEPT_ROOM = 4096;
// two digits at a time
const JSON_DIGITS = "00010203040506070809101112131415161718192021222324252627282930313233343536373839404142434445464748495051525354555657585960616263646566676869707172737475767778798081828384858687888990919293949596979899";

// The text of a JSON value, written while the value is walked: JSON.stringify's (src/generics/lib.generics.ts) and
// JsonValue's. The commas, the lines and their indentation are its own.
@final
export class __JsonText {
    // a text, not an array: a character is stored at its place with no check of the index, and a method keeps the
    // text and the place in locals while it writes (a store of a character may be a store to any field, so with the
    // fields read for each one nothing stayed in a register: TypeScriptCompiler#2565)
    private buffer: string;
    // how much of the buffer is written, and how much there is
    private used: int;
    private room: int;
    private level: int;
    // nothing is written yet in the array or object being written
    private first: boolean;
    // an array's or object's `space` a level, "" for a text of one line
    private space: string;
    // NaN, the infinities and -0 written as they are, for JsonValue.parseExact: a text in between only
    private exact: boolean;
    // the objects being written, the outer first, of those written far inside only (`deep`)
    private inside: any[];
    private insideCount: int;

    public constructor(space: string, exact: boolean) {
        this.buffer = "".resize(120);
        this.used = 0;
        this.room = 120;
        this.level = 0;
        this.first = true;
        if (__MEMORY_MODEL__ == "own") {
            this.space = space + "";
        } else {
            this.space = space;
        }

        this.exact = exact;
        this.insideCount = 0;
    }

    // (the public ones first, in the order of lib.d.ts: a program calls them by their place)
    public text(): string {
        const length = this.used;
        const result = "".resize(length);
        boundedCopy(Ref(result[0]), length, Ref(this.buffer[0]), length);
        return result;
    }

    // before each element of an array; key() does it for an object's member
    public item(): void {
        if (this.first) {
            this.first = false;
        } else {
            this.put(0x2C);
        }

        if (this.space.length > 0) {
            this.line();
        }
    }

    public key(name: string): void {
        if (this.space.length > 0) {
            this.item();
            this.quoted(name);
            this.put(0x3A);
            this.put(0x20);
            return;
        }

        // on one line: the comma, the name in its quotes and the colon, written in one go
        const length: int = name.length;
        this.need(length + 4);
        const buffer = this.buffer;
        let at = this.used;
        if (this.first) {
            this.first = false;
        } else {
            buffer[at] = <char>0x2C;
            at++;
        }

        buffer[at] = <char>0x22;
        at++;
        let i = 0;
        for (; i < length; i++) {
            const c = <int>name[i];
            if (!(c >= 0x20 && c != 0x22 && c != 0x5C)) {
                break;
            }

            buffer[at] = name[i];
            at++;
        }

        this.used = at;
        if (i < length) {
            this.escaped(name, i);
        }

        this.put(0x22);
        this.put(0x3A);
    }

    // an array, or an object
    public begin(isObject: boolean): void {
        this.level++;
        if (this.level > JSON_MAX_DEPTH + 1) {
            throw new RangeError("JSON value is nested too deeply, or contains itself");
        }

        this.put(isObject ? 0x7B : 0x5B);
        this.first = true;
    }

    public end(isObject: boolean): void {
        this.level--;
        if (!this.first) {
            this.line();
        }

        this.put(isObject ? 0x7D : 0x5D);
        this.first = false;
    }

    public none(): void {
        this.raw("null", 0, 4);
    }

    public bool(value: boolean): void {
        if (value) {
            this.raw("true", 0, 4);
        } else {
            this.raw("false", 0, 5);
        }
    }

    // JavaScript's text for a number; JSON has no NaN or Infinity, and no -0
    public num(value: number): void {
        const whole = value > -1000000000 && value < 1000000000 ? <int>value : 0;
        if (whole == value) {
            if (whole != 0) {
                this.integer(whole);
            } else if (this.exact && 1 / value < 0) {
                this.raw("-0", 0, 2);
            } else {
                this.put(0x30);
            }
        } else if (isFinite(value) || this.exact) {
            const text = value.toString();
            this.raw(text, 0, text.length);
        } else {
            this.none();
        }
    }

    public quoted(text: string): void {
        const length: int = text.length;
        this.need(length + 2);
        const buffer = this.buffer;
        let at = this.used;
        buffer[at] = <char>0x22;
        at++;
        // what needs no escape goes as it is, the bytes of a character past ASCII too: the text is UTF-8
        let i = 0;
        for (; i < length; i++) {
            const c = <int>text[i];
            if (!(c >= 0x20 && c != 0x22 && c != 0x5C)) {
                break;
            }

            buffer[at] = text[i];
            at++;
        }

        this.used = at;
        if (i < length) {
            this.escaped(text, i);
        }

        this.put(0x22);
    }

    // the rest of a quoted text, from its first character that is written as an escape
    private escaped(text: string, from: int): void {
        const length: int = text.length;
        let start = from;
        for (let i = from; i < length; i++) {
            const c = <int>text[i];
            if (c >= 0x20 && c != 0x22 && c != 0x5C) {
                continue;
            }

            this.raw(text, start, i - start);
            start = i + 1;
            this.put(0x5C);
            switch (c) {
                case 0x22: this.put(0x22); break;
                case 0x5C: this.put(0x5C); break;
                case 0x08: this.put(0x62); break;
                case 0x0C: this.put(0x66); break;
                case 0x0A: this.put(0x6E); break;
                case 0x0D: this.put(0x72); break;
                case 0x09: this.put(0x74); break;
                default:
                    this.raw("u00", 0, 3);
                    this.put(<int>jsonHexDigit(c >> 4));
                    this.put(<int>jsonHexDigit(c & 15));
                    break;
            }
        }

        this.raw(text, start, length - start);
    }

    // Whether the kept writer is the caller's until it says `give`. Who is given it uses it in a function of its own and
    // is back from that by then: under -mm=rc a reference dropped later would be counted while another thread counts
    public static take(): boolean {
        return __MEMORY_MODEL__ != "own" && atomicrmw(0, Ref(__jsonWriterTaken), 1, 4) == 0;
    }

    public static of(taken: boolean, space: string, exact: boolean): __JsonText {
        if (__MEMORY_MODEL__ == "own") {
            return new __JsonText(space, exact);
        } else {
            if (!taken) {
                return new __JsonText(space, exact);
            }

            const kept = __jsonWriter;
            if (kept === null) {
                const made = new __JsonText(space, exact);
                __jsonWriter = made;
                return made;
            }

            kept.used = 0;
            kept.level = 0;
            kept.first = true;
            kept.space = space;
            kept.exact = exact;
            return kept;
        }
    }

    public static give(): void {
        if (__MEMORY_MODEL__ != "own") {
            __JsonText.forget();
            atomicstore(Ref(__jsonWriterTaken), 0, 5);
        }
    }

    // nothing of the value is held on to
    private static forget(): void {
        if (__MEMORY_MODEL__ != "own") {
            const kept = __jsonWriter;
            if (kept === null) {
                return;
            }

            if (kept.insideCount > 0 || kept.room > JSON_KEPT_ROOM) {
                __jsonWriter = null;
                return;
            }

            kept.space = "";
        }
    }

    // Whether what is written now is far enough inside to look for a circular structure: one gets there, and an ordinary
    // value does not, so nothing is remembered of it (the object as an `any` is an allocation of its own)
    public deep(): boolean {
        return this.level >= 8;
    }

    // before the members of an object, and after them: one it is inside of again is a circular structure
    public enter(value: any): void {
        if (__MEMORY_MODEL__ != "own") {
            if (this.insideCount == 0) {
                this.inside = [];
            }

            for (const outer of this.inside) {
                if (outer === value) {
                    throw new TypeError("Converting circular structure to JSON");
                }
            }

            this.inside.push(value);
            this.insideCount++;
        }
    }

    public leave(): void {
        if (__MEMORY_MODEL__ != "own") {
            this.inside.pop();
            this.insideCount--;
        }
    }

    // What an `any` holds is known at run time only (TypeScriptCompiler#1623). Here, not in lib.generics.ts: the class of
    // what JSON.parse makes is the library's, and no program has to make it (not under -mm=own, which reads no `any` by key).
    // One of the arrays and objects it is inside of again is a circular structure, a TypeError, as in JavaScript (it
    // recursed until the stack ran out, TypeScriptCompiler#1895): looked for far inside only, where one gets to.
    // `given`: what a toJSON() gave, written as it is
    public any(value: any, given: boolean): void {
        if (__MEMORY_MODEL__ != "own") {
            if (value === undefined || value === null) {
                this.none();
            } else if (typeof value === "string") {
                this.quoted(<string>value);
            } else if (typeof value === "number") {
                this.num(<number>value);
            } else if (typeof value === "boolean") {
                this.bool(<boolean>value);
            } else if (typeof value === "function") {
                this.none();
            } else if (this.deep()) {
                if (given) {
                    this.anyMembers(value, true);
                    return;
                }

                this.enter(value);
                this.anyMembers(value, false);
                this.leave();
            } else {
                this.anyMembers(value, given);
            }
        }
    }

    private anyMembers(value: any, given: boolean): void {
        if (__MEMORY_MODEL__ != "own") {
            if (typeof value === "array") {
                this.begin(false);
                const length = <number>value.length;
                for (let i = 0; i < length; i++) {
                    this.item();
                    this.any(value[i], false);
                }

                this.end(false);
                return;
            }

            // what JSON.parse makes
            if (value instanceof ObjectDictionary<any>) {
                this.anyDictionary(<ObjectDictionary<any>>value, value, given);
                return;
            }

            // what its own toJSON() gives, as of one written by its type: a Date is its ISO text (TypeScriptCompiler#2800)
            if (!given && typeof value["toJSON"] === "function") {
                this.anyJson(value);
                return;
            }

            this.begin(true);
            for (const key in value) {
                const field = value[key];
                if (field !== undefined && typeof field !== "function") {
                    this.key(key);
                    this.any(field, false);
                }
            }

            this.end(true);
        }
    }

    private anyJson(value: any): void {
        if (__MEMORY_MODEL__ != "own") {
            // (at any depth: a toJSON() may give what has the object in it, and no deeper)
            this.enter(value);
            this.any(value.toJSON(), true);
            this.leave();
        }
    }

    private anyDictionary(members: ObjectDictionary<any>, value: any, given: boolean): void {
        if (__MEMORY_MODEL__ != "own") {
            if (!given && typeof members["toJSON"] === "function") {
                this.anyJson(value);
                return;
            }

            this.begin(true);
            for (const key in members) {
                const field = members[key];
                if (field !== undefined && typeof field !== "function") {
                    this.key(key);
                    this.any(field, false);
                }
            }

            this.end(true);
        }
    }

    // room for `count` more
    private need(count: int): void {
        if (this.used + count <= this.room) {
            return;
        }

        let room = this.room * 2;
        while (room < this.used + count) {
            room *= 2;
        }

        const bigger = "".resize(room);
        boundedCopy(Ref(bigger[0]), room, Ref(this.buffer[0]), this.used);
        this.buffer = bigger;
        this.room = room;
    }

    private put(c: int): void {
        if (this.used == this.room) {
            this.need(1);
        }

        this.buffer[this.used] = <char>c;
        this.used++;
    }

    // `count` characters of the text from `start` on, as they are
    private raw(text: string, start: int, count: int): void {
        if (count <= 0) {
            return;
        }

        this.need(count);
        boundedCopy(Ref(this.buffer[this.used]), count, Ref(text[start]), count);
        this.used += count;
    }

    private line(): void {
        const width: int = this.space.length;
        if (width == 0) {
            return;
        }

        this.put(0x0A);
        for (let i = 0; i < this.level; i++) {
            this.raw(this.space, 0, width);
        }
    }

    // not 0, and of nine digits at most
    private integer(value: int): void {
        let rest = value;
        if (rest < 0) {
            this.put(0x2D);
            rest = -rest;
        }

        let digits = 1;
        let limit = 10;
        while (digits < 9 && rest >= limit) {
            digits++;
            limit *= 10;
        }

        this.need(digits);
        const buffer = this.buffer;
        let at = this.used + digits;
        this.used = at;
        while (rest >= 10) {
            // (`/` and `%` would divide; the product's whole part is right for every value of nine digits)
            const hundredth = <int>(rest * 0.01);
            const two = (rest - hundredth * 100) * 2;
            rest = hundredth;
            at -= 2;
            buffer[at] = JSON_DIGITS[two];
            buffer[at + 1] = JSON_DIGITS[two + 1];
        }

        if (digits % 2 == 1) {
            buffer[at - 1] = <char>(0x30 + rest);
        }
    }
}

// A JSON value. The compiler has no objects whose fields are found at run time, so `JSON.parse` gives
// one of these and its accessors take the place of `value.field`. What is asked of the wrong kind of
// value is a TypeError; a key or an index that is not there gives a JSON null (`has` tells them apart).
@final
export class JsonValue {
    private tag: int;
    private flag: boolean;
    private num: number;
    private str: string;
    private items: JsonValue[];
    private names: string[];
    // holds the JSON null `at` and `get` give for what is not there: under -mm=own what they return
    // is lent by this value, so a new one could not go back the same way
    private absent: JsonValue[];
    // For an object of JSON_INDEX_FROM members or more: an open-addressed table of the names, each
    // slot a name's position plus one, 0 an empty one. Empty for anything smaller. Not a Map: one
    // built into the library would be built again into a program that uses the same Map.
    private slots: int[];

    // JSON's null
    public constructor() {
        this.tag = JSON_NULL;
        this.flag = false;
        this.num = 0;
        this.str = "";
        this.items = [];
        this.names = [];
        this.absent = [];
        this.slots = [];
    }

    public static ofBoolean(value: boolean): JsonValue {
        const result = new JsonValue();
        result.tag = JSON_BOOLEAN;
        result.flag = value;
        return result;
    }

    public static ofNumber(value: number): JsonValue {
        const result = new JsonValue();
        result.tag = JSON_NUMBER;
        result.num = value;
        return result;
    }

    public static ofString(value: string): JsonValue {
        const result = new JsonValue();
        result.tag = JSON_STRING;
        result.str = value;
        return result;
    }

    public static newArray(): JsonValue {
        const result = new JsonValue();
        result.tag = JSON_ARRAY;
        return result;
    }

    public static newObject(): JsonValue {
        const result = new JsonValue();
        result.tag = JSON_OBJECT;
        return result;
    }

    // what JSON.parse does: a SyntaxError for what is not JSON
    public static parse(text: string): JsonValue {
        // a copy: under -mm=own the parser keeps what it is given, and this function only borrows it
        const parser = new __JsonParser(text + "", false);
        return parser.parseDocument();
    }

    // a text __JsonText wrote as exact
    public static parseExact(text: string): JsonValue {
        const parser = new __JsonParser(text + "", true);
        return parser.parseDocument();
    }

    public get kind(): string {
        switch (this.tag) {
            case JSON_BOOLEAN: return "boolean";
            case JSON_NUMBER: return "number";
            case JSON_STRING: return "string";
            case JSON_ARRAY: return "array";
            case JSON_OBJECT: return "object";
        }

        return "null";
    }

    public isNull(): boolean {
        return this.tag == JSON_NULL;
    }

    public asBoolean(): boolean {
        this.expect(JSON_BOOLEAN, "boolean");
        return this.flag;
    }

    public asNumber(): number {
        this.expect(JSON_NUMBER, "number");
        return this.num;
    }

    public asString(): string {
        this.expect(JSON_STRING, "string");
        return this.str;
    }

    // how many elements an array has, or members an object has
    public get length(): int {
        this.expectContainer();
        return this.items.length;
    }

    // an array's element, or a JSON null past its end
    @lends("this")
    public at(position: int): JsonValue {
        this.expect(JSON_ARRAY, "array");
        if (position < 0 || position >= this.items.length) {
            return this.nothing();
        }

        return this.items[position];
    }

    // `this`: the object itself, so a chain from a new value is the caller's (own spec 78)
    @keeps("value")
    public push(value: JsonValue): this {
        this.expect(JSON_ARRAY, "array");
        this.items.push(value);
        return this;
    }

    // value["name"] and value[0] read through get(), value["name"] = member and value[0] = element
    // write through set()
    [key: number | string]: JsonValue;

    public has(key: string): boolean {
        this.expect(JSON_OBJECT, "object");
        return this.indexOf(key) >= 0;
    }

    // An object's member (a string key) or an array's element (a number), or a JSON null when there
    // is none.
    @lends("this")
    public get(key: number | string): JsonValue {
        let position = -1;
        if (typeof key == "number") {
            this.expect(JSON_ARRAY, "array");
            if (key >= 0 && key < this.items.length) {
                position = <int>key;
            }
        } else {
            this.expect(JSON_OBJECT, "object");
            position = this.indexOf(key);
        }

        if (position < 0) {
            return this.nothing();
        }

        return this.items[position];
    }

    // An object's member (a string key) or an array's element (a number). A key already there keeps
    // its place and takes the new value, and an element past an array's end leaves JSON nulls before
    // it, as in JavaScript.
    // `this`: the object itself, so a chain from a new value is the caller's (own spec 78)
    @keeps("value")
    public set(key: number | string, value: JsonValue): this {
        let position = -1;
        if (typeof key == "number") {
            this.expect(JSON_ARRAY, "array");
            if (key < 0) {
                throw new RangeError("JSON array index is negative");
            }

            position = <int>key;
            while (this.items.length < position) {
                this.items.push(new JsonValue());
            }

            if (position == this.items.length) {
                this.items.length = position + 1;
            }
        } else {
            this.expect(JSON_OBJECT, "object");
            position = this.indexOf(key);
            if (position < 0) {
                position = this.items.length;
                // a copy: only this path takes the key, and under -mm=own a parameter is taken on every path or none
                this.names.push(key + "");
                this.indexAdded(position);
                this.items.length = position + 1;
            }
        }

        // in one place, for the same reason
        this.items[position] = value;
        return this;
    }

    // A copy of the whole value, sharing nothing with it. JSON.stringify uses it under -mm=own, where a
    // JsonValue it is given is only lent to it.
    public clone(): JsonValue {
        const result = new JsonValue();
        result.tag = this.tag;
        result.flag = this.flag;
        result.num = this.num;
        result.str = this.str + "";
        for (const item of this.items) {
            result.items.push(item.clone());
        }

        for (const name of this.names) {
            result.names.push(name + "");
        }

        // the copy finds its names as this one does
        result.indexAdded(result.names.length - 1);
        return result;
    }

    // A copy keeping, of each object in it, only the members named, in the order named: JSON.stringify's replacer
    // array (TypeScriptCompiler#1830)
    public kept(names: string[]): JsonValue {
        if (this.tag == JSON_ARRAY) {
            const list = JsonValue.newArray();
            for (const item of this.items) {
                list.push(item.kept(names));
            }

            return list;
        }

        if (this.tag == JSON_OBJECT) {
            const members = JsonValue.newObject();
            for (const name of names) {
                if (this.has(name)) {
                    members.set(name + "", this.get(name).kept(names));
                }
            }

            return members;
        }

        return this.clone();
    }

    // an object's keys, in their order
    // The value as JavaScript's JSON.parse gives it, in an `any`: an object is a dictionary of its members, an array
    // an any[], null null (TypeScriptCompiler#1782)
    public toAny(): any {
        switch (this.tag) {
            case JSON_BOOLEAN: return this.flag;
            case JSON_NUMBER: return this.num;
            case JSON_STRING: return this.str;
            case JSON_ARRAY: {
                const elements: any[] = [];
                for (const item of this.items) {
                    elements.push(item.toAny());
                }

                return elements;
            }
            case JSON_OBJECT: {
                const members: Record<string, any> = {};
                for (let i = 0; i < this.names.length; i++) {
                    members[this.names[i]] = this.items[i].toAny();
                }

                return members;
            }
        }

        return null;
    }

    // as toAny, each member's value given to JSON.parse's reviver, from the innermost out, and what it returns kept in its
    // place: undefined leaves an object's member out (TypeScriptCompiler#1862)
    public toAnyRevived(reviver: (key: string, value: any) => any): any {
        switch (this.tag) {
            case JSON_ARRAY: {
                const elements: any[] = [];
                for (let i = 0; i < this.items.length; i++) {
                    elements.push(reviver("" + i, this.items[i].toAnyRevived(reviver)));
                }

                return elements;
            }
            case JSON_OBJECT: {
                // (through an array, which takes what the reviver gives under -mm=own, where a dictionary did not; an
                // undefined written to a dictionary is no entry)
                const revived: any[] = [];
                for (let i = 0; i < this.names.length; i++) {
                    revived.push(reviver(this.names[i], this.items[i].toAnyRevived(reviver)));
                }

                const members: Record<string, any> = {};
                for (let i = 0; i < this.names.length; i++) {
                    members[this.names[i]] = revived.shift();
                }

                return members;
            }
        }

        return this.toAny();
    }

    public keys(): string[] {
        this.expect(JSON_OBJECT, "object");
        const result: string[] = [];
        for (const name of this.names) {
            result.push(name);
        }

        return result;
    }

    // the JSON text; `space` indents it, one per level
    public stringify(space = ""): string {
        const taken = __JsonText.take();
        try {
            return this.textBy(taken, space);
        } finally {
            if (taken) {
                __JsonText.give();
            }
        }
    }

    public toString(): string {
        return this.stringify();
    }

    // Its text, as Date's toJSON is. JSON.stringify takes a JsonValue as it is and never calls this; a
    // result of JsonValue here would have it instantiate itself for the same type, which the compiler
    // cannot do.
    public toJSON(): string {
        return this.stringify();
    }

    public write(output: __JsonText): void {
        switch (this.tag) {
            case JSON_BOOLEAN:
                output.bool(this.flag);
                return;
            case JSON_NUMBER:
                output.num(this.num);
                return;
            case JSON_STRING:
                output.quoted(this.str);
                return;
            case JSON_ARRAY:
            case JSON_OBJECT:
                this.writeContainer(output);
                return;
        }

        output.none();
    }

    @lends("this")
    private nothing(): JsonValue {
        if (this.absent.length == 0) {
            this.absent.push(new JsonValue());
        }

        return this.absent[0];
    }

    // Where the key is among the names, or -1. A few names are looked through; from JSON_INDEX_FROM
    // on they are found through `slots`, as looking through them for every member made reading an
    // object of n members cost n * n.
    private indexOf(key: string): int {
        const size: int = this.slots.length;
        if (size == 0) {
            const count: int = this.names.length;
            for (let i = 0; i < count; i++) {
                if (this.names[i] == key) return i;
            }

            return -1;
        }

        let slot: int = <int>(<uint>HashHelpers.hashCodeString(key) % <uint>size);
        while (true) {
            const at = this.slots[slot];
            if (at == 0) {
                return -1;
            }

            if (this.names[at - 1] == key) {
                return at - 1;
            }

            slot++;
            if (slot == size) {
                slot = 0;
            }
        }
    }

    // puts the name at `position` into the table, which has a free slot for it
    private addSlot(position: int): void {
        const size: int = this.slots.length;
        let slot: int = <int>(<uint>HashHelpers.hashCodeString(this.names[position]) % <uint>size);
        while (this.slots[slot] != 0) {
            slot++;
            if (slot == size) {
                slot = 0;
            }
        }

        this.slots[slot] = position + 1;
    }

    // Called once a name has been added at `position`. The table is made when there are
    // JSON_INDEX_FROM names, and again, twice the size, whenever it is half full: it then holds
    // every name, so indexOf only reads it.
    private indexAdded(position: int): void {
        const count: int = this.names.length;
        if (count < JSON_INDEX_FROM) {
            return;
        }

        if (this.slots.length >= count * 2) {
            this.addSlot(position);
            return;
        }

        const size: int = count * 4;
        let slots: int[] = [];
        slots.length = size;
        for (let i = 0; i < size; i++) {
            slots[i] = 0;
        }

        this.slots = slots;
        for (let i = 0; i < count; i++) {
            this.addSlot(i);
        }
    }

    private expect(tag: int, name: string): void {
        if (this.tag != tag) {
            throw new TypeError(`JSON value is not a ${name}`);
        }
    }

    private expectContainer(): void {
        if (this.tag != JSON_ARRAY && this.tag != JSON_OBJECT) {
            throw new TypeError("JSON value is not an array or an object");
        }
    }

    private textBy(taken: boolean, space: string): string {
        const output = __JsonText.of(taken, space, false);
        this.write(output);
        return output.text();
    }

    private writeContainer(output: __JsonText): void {
        const isObject = this.tag == JSON_OBJECT;
        output.begin(isObject);
        const count: int = this.items.length;
        for (let i = 0; i < count; i++) {
            if (isObject) {
                output.key(this.names[i]);
            } else {
                output.item();
            }

            this.items[i].write(output);
        }

        output.end(isObject);
    }
}

// RFC 8259, as JSON.parse reads it: no comments, no trailing commas, whitespace only between tokens.
@final
export class __JsonParser {
    private pos: int;
    private depth: int;
    private size: int;

    @keeps("text")
    public constructor(private text: string, private exact: boolean) {
        this.pos = 0;
        this.depth = 0;
        this.size = text.length;
    }

    // (these first, in the order of lib.d.ts: JsNode.parse in a program calls them by their place)
    // the byte at the position, or -1 at the end of the text
    public peek(): int {
        if (this.pos < this.size) {
            return <int>this.text[this.pos];
        }

        return -1;
    }

    // past the bracket that opens an array or an object: whether anything is in it
    public opens(close: int): boolean {
        this.enter();
        this.pos++;
        this.skipSpace();
        if (this.peek() != close) {
            return true;
        }

        this.pos++;
        this.depth--;
        return false;
    }

    // after an element or a member: whether a comma follows, and so another one
    public goesOn(close: int): boolean {
        this.skipSpace();
        const c = this.peek();
        if (c != 0x2C && c != close) {
            this.fail();
        }

        this.pos++;
        if (c == 0x2C) {
            return true;
        }

        this.depth--;
        return false;
    }

    // a member's name, up to its value
    public parseKey(): string {
        this.skipSpace();
        if (this.peek() != 0x22) {
            this.fail();
        }

        const key = this.parseString();
        this.skipSpace();
        if (this.peek() != 0x3A) {
            this.fail();
        }

        this.pos++;
        this.skipSpace();
        return key;
    }

    public parseString(): string {
        this.pos++;
        const start = this.pos;
        // most have no escape: a part of the text
        while (this.pos < this.size) {
            const c = <int>this.text[this.pos];
            if (c == 0x22) {
                const end = this.pos;
                this.pos++;
                return this.text.substring(start, end);
            }

            if (c == 0x5C || c < 0x20) {
                break;
            }

            this.pos++;
        }

        const output: char[] = [];
        for (let i = start; i < this.pos; i++) {
            output.push(this.text[i]);
        }

        while (true) {
            const c = this.peek();
            if (c < 0x20) {
                // the end of the text, or a control character, which JSON has only escaped
                this.fail();
            }

            this.pos++;
            if (c == 0x22) {
                break;
            }

            if (c == 0x5C) {
                this.parseEscape(output);
            } else {
                output.push(<char>c);
            }
        }

        output.push(<char>0);
        // a copy: output goes with this function
        return <string><Opaque>Ref(output[0]) + "";
    }

    public parseNumber(): number {
        const start = this.pos;
        const negative = this.peek() == 0x2D;
        if (negative) {
            this.pos++;
            if (this.exact && this.peek() == 0x49) {
                this.expectWord("Infinity");
                return Number.NEGATIVE_INFINITY;
            }
        }

        // a leading zero stands alone
        const from = this.pos;
        if (this.peek() == 0x30) {
            this.pos++;
        } else {
            this.digits();
        }

        // up to 15 digits: an integer the number holds exactly
        let simple = this.pos - from <= 15;
        const to = this.pos;
        if (this.peek() == 0x2E) {
            simple = false;
            this.pos++;
            this.digits();
        }

        if (this.peek() == 0x65 || this.peek() == 0x45) {
            simple = false;
            this.pos++;
            if (this.peek() == 0x2B || this.peek() == 0x2D) {
                this.pos++;
            }

            this.digits();
        }

        if (!simple) {
            return parseFloat(this.text.substring(start, this.pos));
        }

        let value: number = 0;
        for (let i = from; i < to; i++) {
            value = value * 10 + (<int>this.text[i] - 0x30);
        }

        return negative ? -value : value;
    }

    public expectWord(word: string): void {
        for (let i = 0; i < word.length; i++) {
            if (this.peek() != <int>word[i]) {
                this.fail();
            }

            this.pos++;
        }
    }

    public skipSpace(): void {
        let c = this.peek();
        while (c == 0x20 || c == 0x0A || c == 0x0D || c == 0x09) {
            this.pos++;
            c = this.peek();
        }
    }

    // after it: nothing else is in the text
    public finish(): void {
        this.skipSpace();
        if (this.pos != this.size) {
            this.fail();
        }
    }

    // no value starts here
    public refuse(): void {
        this.fail();
    }

    public parseDocument(): JsonValue {
        this.skipSpace();
        const value = this.parseValue();
        this.finish();
        return value;
    }

    // as parseDocument, the value as JavaScript's JSON.parse gives it (JsonValue.toAny), made at once
    public parseAnyDocument(): any {
        this.skipSpace();
        const value = this.parseAny();
        this.finish();
        return value;
    }

    private parseAny(): any {
        const c = this.peek();
        if (c == 0x7B) return this.parseAnyObject();
        if (c == 0x5B) return this.parseAnyArray();
        if (c == 0x22) return this.parseString();
        if (c == 0x2D || this.isDigit(c)) return this.parseNumber();
        if (c == 0x74) {
            this.expectWord("true");
            return true;
        }

        if (c == 0x66) {
            this.expectWord("false");
            return false;
        }

        if (c == 0x6E) {
            this.expectWord("null");
            return null;
        }

        this.fail();
        return null;
    }

    private parseAnyArray(): any {
        const result: any[] = [];
        if (this.opens(0x5D)) {
            do {
                this.skipSpace();
                result.push(this.parseAny());
            } while (this.goesOn(0x5D));
        }

        return result;
    }

    private parseAnyObject(): any {
        const result: Record<string, any> = {};
        if (this.opens(0x7D)) {
            do {
                const key = this.parseKey();
                result[key] = this.parseAny();
            } while (this.goesOn(0x7D));
        }

        return result;
    }

    private fail(): void {
        if (this.pos >= this.size) {
            throw new SyntaxError("Unexpected end of JSON input");
        }

        throw new SyntaxError(`Unexpected token in JSON at position ${this.pos}`);
    }

    private parseValue(): JsonValue {
        const c = this.peek();
        if (c == 0x7B) return this.parseObject();
        if (c == 0x5B) return this.parseArray();
        if (c == 0x22) return JsonValue.ofString(this.parseString());
        if (c == 0x2D || this.isDigit(c)) return JsonValue.ofNumber(this.parseNumber());
        if (c == 0x74) {
            this.expectWord("true");
            return JsonValue.ofBoolean(true);
        }

        if (c == 0x66) {
            this.expectWord("false");
            return JsonValue.ofBoolean(false);
        }

        if (c == 0x6E) {
            this.expectWord("null");
            return new JsonValue();
        }

        if (this.exact && c == 0x4E) {
            this.expectWord("NaN");
            return JsonValue.ofNumber(Number.NaN);
        }

        if (this.exact && c == 0x49) {
            this.expectWord("Infinity");
            return JsonValue.ofNumber(Number.POSITIVE_INFINITY);
        }

        this.fail();
        return new JsonValue();
    }

    private enter(): void {
        this.depth++;
        if (this.depth > JSON_MAX_DEPTH) {
            throw new RangeError("JSON text is nested too deeply");
        }
    }

    private parseArray(): JsonValue {
        const result = JsonValue.newArray();
        if (this.opens(0x5D)) {
            do {
                this.skipSpace();
                result.push(this.parseValue());
            } while (this.goesOn(0x5D));
        }

        return result;
    }

    private parseObject(): JsonValue {
        const result = JsonValue.newObject();
        if (this.opens(0x7D)) {
            do {
                const key = this.parseKey();
                result.set(key, this.parseValue());
            } while (this.goesOn(0x7D));
        }

        return result;
    }

    private isDigit(c: int): boolean {
        return c >= 0x30 && c <= 0x39;
    }

    private digits(): void {
        if (!this.isDigit(this.peek())) {
            this.fail();
        }

        while (this.isDigit(this.peek())) {
            this.pos++;
        }
    }

    private parseHex4(): int {
        let code = 0;
        for (let i = 0; i < 4; i++) {
            const c = this.peek();
            let digit = -1;
            if (c >= 0x30 && c <= 0x39) {
                digit = c - 0x30;
            } else if (c >= 0x61 && c <= 0x66) {
                digit = c - 0x61 + 10;
            } else if (c >= 0x41 && c <= 0x46) {
                digit = c - 0x41 + 10;
            }

            if (digit < 0) {
                this.fail();
            }

            code = code * 16 + digit;
            this.pos++;
        }

        return code;
    }

    private appendCodePoint(output: char[], code: int): void {
        if (code < 0x80) {
            output.push(<char>code);
        } else if (code < 0x800) {
            output.push(<char>(0xC0 | (code >> 6)));
            output.push(<char>(0x80 | (code & 63)));
        } else if (code < 0x10000) {
            output.push(<char>(0xE0 | (code >> 12)));
            output.push(<char>(0x80 | ((code >> 6) & 63)));
            output.push(<char>(0x80 | (code & 63)));
        } else {
            output.push(<char>(0xF0 | (code >> 18)));
            output.push(<char>(0x80 | ((code >> 12) & 63)));
            output.push(<char>(0x80 | ((code >> 6) & 63)));
            output.push(<char>(0x80 | (code & 63)));
        }
    }

    // After the backslash-u of a code unit. A surrogate pair is one character; a surrogate alone has
    // no UTF-8 form and becomes U+FFFD. A string here ends at its first 0, so an escaped 0 would cut
    // it short without a word: that is an error instead.
    private parseUnicodeEscape(output: char[]): void {
        let code = this.parseHex4();
        if (code == 0) {
            throw new SyntaxError("\\u0000 in a JSON string is not supported: a string ends at its first 0");
        }

        if (code >= 0xD800 && code <= 0xDBFF) {
            const start = this.pos;
            let low = 0;
            if (this.peek() == 0x5C) {
                this.pos++;
                if (this.peek() == 0x75) {
                    this.pos++;
                    low = this.parseHex4();
                }
            }

            if (low >= 0xDC00 && low <= 0xDFFF) {
                code = 0x10000 + ((code - 0xD800) << 10) + (low - 0xDC00);
            } else {
                // what followed was not this one's other half: it is read again on its own
                this.pos = start;
                code = 0xFFFD;
            }
        } else if (code >= 0xDC00 && code <= 0xDFFF) {
            code = 0xFFFD;
        }

        this.appendCodePoint(output, code);
    }

    private parseEscape(output: char[]): void {
        const c = this.peek();
        let plain = -1;
        switch (c) {
            case 0x22: plain = 0x22; break;
            case 0x5C: plain = 0x5C; break;
            case 0x2F: plain = 0x2F; break;
            case 0x62: plain = 0x08; break;
            case 0x66: plain = 0x0C; break;
            case 0x6E: plain = 0x0A; break;
            case 0x72: plain = 0x0D; break;
            case 0x74: plain = 0x09; break;
        }

        if (plain >= 0) {
            output.push(<char>plain);
            this.pos++;
            return;
        }

        if (c == 0x75) {
            this.pos++;
            this.parseUnicodeEscape(output);
            return;
        }

        this.fail();
    }
}

// JSON.parse gives what JavaScript's does, in an `any` (`JSON.parse(t).a`, TypeScriptCompiler#1782); JsonValue.parse
// gives the JsonValue, read by its accessors - as under -mm=own, which reads no `any` by key
export namespace JSON {
    // the reviver is given the whole text's value last, with the key ""
    export function parse(text: string, reviver?: (key: string, value: any) => any): any {
        if (reviver !== undefined) {
            return reviver("", JsonValue.parse(text).toAnyRevived(reviver));
        }

        const parser = new __JsonParser(text + "", false);
        return parser.parseAnyDocument();
    }
}

// performance.now(): the milliseconds since it was first asked (TypeScriptCompiler#1834), with their fraction, on a
// clock that only goes forward (#200: it was Date.now, whole milliseconds, which times no short piece of code)
let __performanceOrigin: number = -1;
let __performanceStarted = false;
export static class performance {
    public now(): number {
        const t: number = monotonicMilliseconds();
        if (!__performanceStarted) {
            __performanceStarted = true;
            __performanceOrigin = t;
        }

        return t - __performanceOrigin;
    }
}

// setTimeout / setInterval (TypeScriptCompiler#1824, USER RULING 2026-12-18): a callback waits, and they run after main
// returns (the compiler calls __run_timers then), in time order - by the time each is due, then by the order they were
// set - the program sleeping until each is due. A delay under 1 ms is 1, as in Node.
class __Timer {
    constructor(public id: number, public due: number, public interval: number, public order: number, public callback: () => void) {}
}

let __timers: __Timer[] = [];
let __timerLastId = 0;
let __timerOrder = 0;

// (each of setTimeout and setInterval keeps the callback itself: under -mm=own one given on to a function that keeps it
// is refused)
function __timerDelay(ms?: number): number {
    return ms === undefined || !(ms >= 1) ? 1 : ms;
}

function __removeTimer(id: number): void {
    for (let i = 0; i < __timers.length; i++) {
        if (__timers[i].id == id) {
            __timers.splice(i, 1);
            return;
        }
    }
}

export function setTimeout(callback: () => void, ms?: number): number {
    const now: number = Date.now();
    __timerLastId++;
    __timerOrder++;
    // (-mm=own: an exported function only borrows its arguments, and the timer would keep the callback)
    if (__MEMORY_MODEL__ == "own") {
        throw new TypeError("setTimeout is not supported under -mm=own");
    } else {
        __timers.push(new __Timer(__timerLastId, now + __timerDelay(ms), -1, __timerOrder, callback));
    }
    return __timerLastId;
}

export function setInterval(callback: () => void, ms?: number): number {
    const delay = __timerDelay(ms);
    const now: number = Date.now();
    __timerLastId++;
    __timerOrder++;
    // (-mm=own: an exported function only borrows its arguments, and the timer would keep the callback)
    if (__MEMORY_MODEL__ == "own") {
        throw new TypeError("setInterval is not supported under -mm=own");
    } else {
        __timers.push(new __Timer(__timerLastId, now + delay, delay, __timerOrder, callback));
    }
    return __timerLastId;
}

export function clearTimeout(id?: number): void {
    if (id !== undefined) __removeTimer(id);
}

export function clearInterval(id?: number): void {
    if (id !== undefined) __removeTimer(id);
}

// queueMicrotask(f) (TypeScriptCompiler#2038): f runs when the code running now is done - before every timer, as a
// microtask does: a timer due at once, ahead of the others. (-mm=own: it runs at once, as a promise's callback does - a
// timer would keep the callback, which an exported function only borrows)
export function queueMicrotask(callback: () => void): void {
    if (__MEMORY_MODEL__ == "own") {
        callback();
    } else {
        __timerLastId++;
        __timerOrder++;
        __timers.push(new __Timer(__timerLastId, 0, -1, __timerOrder, callback));
    }
}

// the timers' callbacks, each when it is due, until none waits
@dllname("__run_timers")
export function __run_timers(): void {
    while (__timers.length > 0) {
        let next = 0;
        for (let i = 1; i < __timers.length; i++) {
            const t = __timers[i];
            const n = __timers[next];
            if (t.due < n.due || (t.due == n.due && t.order < n.order)) {
                next = i;
            }
        }

        const timer = __timers[next];
        const now: number = Date.now();
        if (timer.due > now) {
            sleep_ms(<i32>(timer.due - now));
        }

        if (timer.interval < 0) {
            __timers.splice(next, 1);
        }

        timer.callback();

        // an interval comes again, unless its callback cleared it
        if (timer.interval >= 0) {
            for (let i = 0; i < __timers.length; i++) {
                if (__timers[i].id == timer.id) {
                    timer.due += timer.interval;
                    __timerOrder++;
                    timer.order = __timerOrder;
                    break;
                }
            }
        }
    }
}

// how many console.group are open
let __consoleGroups: int = 0;

export static class console {
    // The next line of stdin without its line break ("\n" or "\r\n"), or null at the end of input.
    // A last line with no line break is still a line. A member of console, not a global function:
    // a global readLine would clash with any program's own. See src/wrappers/io.cpp.
    public readLine(): string | null {
        const length = stdio_read_line();
        if (length < 0) return null;

        let buffer: char[] = [];
        buffer.length = length + 1;
        buffer[length] = <char>0;
        if (length > 0) stdio_line_copy_to(<string><Opaque>Ref(buffer[0]), length);
        // a copy: buffer goes with this function
        return <string><Opaque>Ref(buffer[0]) + "";
    }

    public assert(condition?: boolean, ...data: string[]): void {
        assert(condition || false, data.length > 0 ? data[0] : "");
    }

    public log(...data: string[]): void {
        this.printData(1, data);
    }

    public warn(...data: string[]): void {
        this.printData(2, data);
    }

    public error(...data: string[]): void {
        this.printData(2, data);
    }

    public info(...data: string[]): void {
        this.printData(1, data);
    }

    public debug(...data: string[]): void {
        this.printData(1, data);
    }

    // What is printed after it, up to its groupEnd, is two columns to the right (TypeScriptCompiler#2148)
    public group(...data: string[]): void {
        if (data.length > 0) this.printData(1, data);
        __consoleGroups++;
    }

    public groupCollapsed(...data: string[]): void {
        if (data.length > 0) this.printData(1, data);
        __consoleGroups++;
    }

    public groupEnd(): void {
        if (__consoleGroups > 0) __consoleGroups--;
    }

    private printData(fileNo: int, data: string[]): void {
        if (__consoleGroups > 0) this.printGroupStart(fileNo);
        // the arguments the first one's placeholders take (`console.log("%s: %d", name, n)`)
        let next = 1;
        if (data.length > 1 && data[0] != null && data[0].indexOf("%") >= 0) {
            next = this.printFormat(fileNo, data);
        } else if (data.length > 0) {
            this.print(fileNo, data[0]);
        }

        for (let i = next; i < data.length; i++) {
            this.print(fileNo, " ");
            this.print(fileNo, data[i]);
        }

        this.print(fileNo, "\n");
    }

    // The first argument with its placeholders replaced by the arguments after it, as Node's
    // util.format: %s %d %i %f %j %o %O %c each take the next argument (%c is CSS, and prints nothing),
    // %% is "%". The arguments are strings already: %i is the integer part, the others the text
    // itself. A placeholder with no argument left stays as it is. Returns the first argument not taken.
    private printFormat(fileNo: int, data: string[]): int {
        const format = data[0];
        let next = 1;
        let run = 0;
        let i = 0;
        while (i < format.length - 1) {
            if (format.charCodeAt(i) != 37 /* % */) {
                i++;
                continue;
            }

            const c = format.charCodeAt(i + 1);
            if (c == 37) {
                this.print(fileNo, format.substring(run, i + 1));
                i += 2;
                run = i;
                continue;
            }

            const takes = c == 115 /* s */ || c == 100 /* d */ || c == 105 /* i */ || c == 102 /* f */
                || c == 106 /* j */ || c == 111 /* o */ || c == 79 /* O */ || c == 99 /* c */;
            if (!takes || next >= data.length) {
                i++;
                continue;
            }

            this.print(fileNo, format.substring(run, i));
            const value = data[next++];
            if (c == 105) {
                const dot = value == null ? -1 : value.indexOf(".");
                this.print(fileNo, dot >= 0 ? value.substring(0, dot) : value);
            } else if (c != 99) {
                this.print(fileNo, value);
            }

            i += 2;
            run = i;
        }

        this.print(fileNo, format.substring(run));
        return next;
    }

    private print(fileNo: int, data: string): void {
        // a null string (`console.log(s)` of a `let s: string = null` without strict null checks) is "null"; it was
        // read through
        if (data == null) {
            stdio_write(fileNo, "null", 4);
            return;
        }

        // stdio_write, not write: going through stdio keeps this in the same buffer
        // as print()/assert(), which lower to puts(). See src/wrappers/io.cpp.
        if (__consoleGroups == 0 || data.indexOf("\n") < 0 || data == "\n") {
            stdio_write(fileNo, data, data.length);
            return;
        }

        // (each line of a text in a group starts where the group does)
        let start = 0;
        while (true) {
            const end = data.indexOf("\n", start);
            const line = end < 0 ? data.substring(start) : data.substring(start, end + 1);
            stdio_write(fileNo, line, line.length);
            if (end < 0) break;
            this.printGroupStart(fileNo);
            start = end + 1;
        }
    }

    private printGroupStart(fileNo: int): void {
        for (let i = 0; i < __consoleGroups; i++) stdio_write(fileNo, "  ", 2);
    }
}

// Intl's formats of numbers and dates, by what the values format themselves by: a number's text is en-US's, there being no
// data of the locales (TypeScriptCompiler#1975)
export namespace Intl {
    @final
    @owned
    export class NumberFormat {
        private locale: string;
        private options: ToLocaleStringOptions | undefined;

        @keeps("locale", "options")
        constructor(locale = "en-US", options?: ToLocaleStringOptions) {
            this.locale = locale;
            this.options = options;
        }

        public format(value: number): string {
            return value.toLocaleString(this.locale, this.options);
        }
    }

    @final
    @owned
    export class DateTimeFormat {
        private locale: string;
        private options: __DateFormat | undefined;

        @keeps("locale", "options")
        constructor(locale = "en-US", options?: __DateFormat) {
            this.locale = locale;
            this.options = options;
        }

        // a time alone, a date with a time, or a date, by the options given
        public format(value: Date): string {
            const options = this.options;
            if (options) {
                const time = options.hour !== undefined || options.minute !== undefined || options.second !== undefined
                    || options.timeStyle !== undefined;
                const date = options.weekday !== undefined || options.year !== undefined || options.month !== undefined
                    || options.day !== undefined || options.dateStyle !== undefined;
                if (time && !date) return value.toLocaleTimeString(this.locale, options);
                if (time) return value.toLocaleString(this.locale, options);
            }

            return value.toLocaleDateString(this.locale, options);
        }
    }
}

// Temporal, the ISO 8601 calendar's part of it: Duration, Instant, PlainDate, PlainTime,
// PlainDateTime and Now. Not here: ZonedDateTime, PlainYearMonth, PlainMonthDay, time zones other
// than UTC and the system's present offset, other calendars, and the options bags (largestUnit,
// smallestUnit, rounding, overflow). Where JavaScript takes options the default is used, and an
// overflowing day is constrained to the month's last. Instant.epochNanoseconds is a 64-bit bigint, so
// an Instant is between the years 1677 and 2262 when it is read that way.
// In each class the members lib.d.ts declares come first, in its order: a program calls them by
// their place in the class's table.
export namespace Temporal {
    const NS_PER_SECOND = 1000000000;
    const SECONDS_PER_DAY = 86400;

    // the units, largest first, as Duration's fields are
    const YEARS = 0;
    const MONTHS = 1;
    const WEEKS = 2;
    const DAYS = 3;
    const HOURS = 4;
    const MINUTES = 5;
    const SECONDS = 6;

    function isLeapYear(year: int): boolean {
        return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    }

    function daysInMonthOf(year: int, month: int): int {
        if (month == 2) return isLeapYear(year) ? 29 : 28;
        if (month == 4 || month == 6 || month == 9 || month == 11) return 30;
        return 31;
    }

    // the days from 1970-01-01 to the date (H. Hinnant's days_from_civil)
    function epochDays(year: int, month: int, day: int): int {
        const y = month <= 2 ? year - 1 : year;
        const era = Math.floor(y / 400);
        const yoe = y - era * 400;
        const mp = (month + 9) % 12;
        const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
        const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
        return <int>(era * 146097 + doe - 719468);
    }

    // the date that many days from 1970-01-01 (civil_from_days)
    function dateOfEpochDays(days: int): PlainDate {
        const z = days + 719468;
        const era = Math.floor(z / 146097);
        const doe = z - era * 146097;
        const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
        const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
        const mp = Math.floor((5 * doy + 2) / 153);
        const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
        const month = mp < 10 ? mp + 3 : mp - 9;
        const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
        return new PlainDate(<int>year, <int>month, <int>day);
    }

    function pad(value: number, width: int): string {
        let text = "" + value;
        while (text.length < width) text = "0" + text;
        return text;
    }

    function yearText(year: int): string {
        if (year >= 0 && year <= 9999) return pad(year, 4);
        return (year < 0 ? "-" : "+") + pad(Math.abs(year), 6);
    }

    // the nine digits of a fraction of a second, its trailing zeros gone; "" for none
    function fractionText(nanoseconds: number): string {
        if (nanoseconds == 0) return "";
        let text = pad(nanoseconds, 9);
        while (text.endsWith("0")) text = text.substring(0, text.length - 1);
        return "." + text;
    }

    function timeText(hour: int, minute: int, second: int, nanoseconds: number): string {
        return pad(hour, 2) + ":" + pad(minute, 2) + ":" + pad(second, 2) + fractionText(nanoseconds);
    }

    function invalid(what: string): RangeError {
        return new RangeError("Invalid " + what);
    }

    // An ISO 8601 text, read one part at a time: each read throws a RangeError for what it cannot
    // read. `at` is where the next part starts.
    class IsoReader {
        public at = 0;

        constructor(public text: string) {
        }

        public get done(): boolean {
            return this.at >= this.text.length;
        }

        public peek(): int {
            return this.at < this.text.length ? this.text.charCodeAt(this.at) : -1;
        }

        public take(code: int): boolean {
            if (this.peek() == code) {
                this.at++;
                return true;
            }

            return false;
        }

        public digits(count: int): int {
            let value = 0;
            for (let i = 0; i < count; i++) {
                const c = this.peek();
                if (c < 48 || c > 57) throw invalid("ISO 8601 string: " + this.text);
                value = value * 10 + (c - 48);
                this.at++;
            }

            return value;
        }

        // YYYY-MM-DD, or ±YYYYYY-MM-DD
        public date(): int[] {
            let year: int;
            if (this.peek() == 43 || this.peek() == 45) {
                const negative = this.peek() == 45;
                this.at++;
                year = this.digits(6);
                if (negative) year = -year;
            } else {
                year = this.digits(4);
            }

            if (!this.take(45)) throw invalid("ISO 8601 date: " + this.text);
            const month = this.digits(2);
            if (!this.take(45)) throw invalid("ISO 8601 date: " + this.text);
            const day = this.digits(2);
            return [year, month, day];
        }

        // HH:MM[:SS[.fffffffff]]: hour, minute, second and the fraction in nanoseconds
        public time(): int[] {
            const hour = this.digits(2);
            if (!this.take(58)) throw invalid("ISO 8601 time: " + this.text);
            const minute = this.digits(2);
            let second = 0;
            let fraction = 0;
            if (this.take(58)) {
                second = this.digits(2);
                if (this.take(46) || this.take(44)) {
                    let count = 0;
                    while (count < 9 && this.peek() >= 48 && this.peek() <= 57) {
                        fraction = fraction * 10 + (this.peek() - 48);
                        this.at++;
                        count++;
                    }

                    if (count == 0) throw invalid("ISO 8601 time: " + this.text);
                    for (; count < 9; count++) fraction = fraction * 10;
                }
            }

            return [hour, minute, second, fraction];
        }

        // the date, then "T" or a space and the time when there is one
        public dateTime(): int[] {
            const date = this.date();
            let time = [0, 0, 0, 0];
            if (this.take(84) || this.take(116) || this.take(32)) {
                time = this.time();
            }

            return [date[0], date[1], date[2], time[0], time[1], time[2], time[3]];
        }

        // Z, or ±HH:MM: the offset from UTC in seconds
        public offset(): int {
            if (this.take(90) || this.take(122)) return 0;
            const c = this.peek();
            if (c != 43 && c != 45) throw invalid("ISO 8601 offset: " + this.text);
            this.at++;
            const hours = this.digits(2);
            this.take(58);
            const minutes = this.digits(2);
            const seconds = hours * 3600 + minutes * 60;
            return c == 45 ? -seconds : seconds;
        }

        public end(): void {
            // an annotation, as [u-ca=iso8601], is allowed and ignored
            if (this.peek() == 91) {
                const close = this.text.indexOf("]", this.at);
                if (close >= 0) this.at = close + 1;
            }

            if (!this.done) throw invalid("ISO 8601 string: " + this.text);
        }
    }

    function checkDate(year: int, month: int, day: int): void {
        if (month < 1 || month > 12 || day < 1 || day > daysInMonthOf(year, month)) {
            throw invalid("date: " + year + "-" + month + "-" + day);
        }
    }

    function checkTime(hour: int, minute: int, second: int, millisecond: int, microsecond: int, nanosecond: int): void {
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59
            || millisecond < 0 || millisecond > 999 || microsecond < 0 || microsecond > 999
            || nanosecond < 0 || nanosecond > 999) {
            throw invalid("time");
        }
    }

    // A span of seconds and the nanoseconds past them, the nanoseconds in [0, 1e9): exact over any
    // span a Duration can hold, where nanoseconds alone in a number lose digits past 104 days.
    class Span {
        constructor(public seconds: number, public nanoseconds: number) {
            const carry = Math.floor(this.nanoseconds / NS_PER_SECOND);
            this.seconds = this.seconds + carry;
            this.nanoseconds = this.nanoseconds - carry * NS_PER_SECOND;
        }

        public plus(other: Span): Span {
            return new Span(this.seconds + other.seconds, this.nanoseconds + other.nanoseconds);
        }

        public minus(other: Span): Span {
            return new Span(this.seconds - other.seconds, this.nanoseconds - other.nanoseconds);
        }

        public get sign(): int {
            if (this.seconds < 0) return -1;
            if (this.seconds > 0 || this.nanoseconds > 0) return 1;
            return 0;
        }

        public compare(other: Span): int {
            return this.minus(other).sign;
        }

        // as a Duration whose largest unit is `largest` (DAYS to SECONDS), each field with its sign
        public toDuration(largest: int): Duration {
            const sign = this.sign;
            let seconds = this.seconds;
            let nanoseconds = this.nanoseconds;
            if (sign < 0) {
                // the magnitude: -(seconds + nanoseconds / 1e9)
                seconds = -seconds;
                if (nanoseconds > 0) {
                    seconds = seconds - 1;
                    nanoseconds = NS_PER_SECOND - nanoseconds;
                }
            }

            let days = 0;
            let hours = 0;
            let minutes = 0;
            if (largest <= DAYS) {
                days = Math.floor(seconds / SECONDS_PER_DAY);
                seconds = seconds - days * SECONDS_PER_DAY;
            }

            if (largest <= HOURS) {
                hours = Math.floor(seconds / 3600);
                seconds = seconds - hours * 3600;
            }

            if (largest <= MINUTES) {
                minutes = Math.floor(seconds / 60);
                seconds = seconds - minutes * 60;
            }

            const milliseconds = Math.floor(nanoseconds / 1000000);
            const microseconds = Math.floor(nanoseconds / 1000) % 1000;
            const rest = nanoseconds % 1000;
            return new Duration(0, 0, 0, days * sign, hours * sign, minutes * sign, seconds * sign,
                milliseconds * sign, microseconds * sign, rest * sign);
        }
    }

    function unitOf(name: string): int {
        if (name == "year" || name == "years") return YEARS;
        if (name == "month" || name == "months") return MONTHS;
        if (name == "week" || name == "weeks") return WEEKS;
        if (name == "day" || name == "days") return DAYS;
        if (name == "hour" || name == "hours") return HOURS;
        if (name == "minute" || name == "minutes") return MINUTES;
        if (name == "second" || name == "seconds") return SECONDS;
        if (name == "millisecond" || name == "milliseconds") return 7;
        if (name == "microsecond" || name == "microseconds") return 8;
        if (name == "nanosecond" || name == "nanoseconds") return 9;
        throw invalid("unit: " + name);
    }

    // A length of time in years, months, weeks, days, hours, minutes, seconds, milliseconds,
    // microseconds and nanoseconds. Every field is a whole number, and none has a sign the others
    // do not. Without a date to count from (JavaScript's relativeTo, not here) a year, a month and a
    // week have no length, so add, subtract, compare and total refuse a Duration that has them, and a
    // day is 24 hours.
    @final
    export class Duration {
        private fields: number[];

        public constructor(years: number = 0, months: number = 0, weeks: number = 0, days: number = 0,
            hours: number = 0, minutes: number = 0, seconds: number = 0, milliseconds: number = 0,
            microseconds: number = 0, nanoseconds: number = 0) {
            const fields = [years, months, weeks, days, hours, minutes, seconds, milliseconds, microseconds, nanoseconds];
            let sign = 0;
            for (let i = 0; i < 10; i++) {
                const v = fields[i];
                if (!isFinite(v) || Math.trunc(v) != v) {
                    throw invalid("duration: a field is not a whole number");
                }

                // -0 is 0
                if (v == 0) {
                    fields[i] = 0;
                    continue;
                }

                const s = v < 0 ? -1 : 1;
                if (sign != 0 && s != sign) {
                    throw invalid("duration: mixed signs");
                }

                sign = s;
            }

            this.fields = fields;
        }

        // P[nY][nM][nW][nD][T[nH][nM][n[.fffffffff]S]], with a sign before the P for a negative one
        public static from(text: string): Duration {
            const reader = new IsoReader(text);
            let sign = 1;
            if (reader.take(45)) {
                sign = -1;
            } else {
                reader.take(43);
            }

            if (!reader.take(80) && !reader.take(112)) throw invalid("ISO 8601 duration: " + text);
            const fields = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
            let inTime = false;
            let any = false;
            let last = -1;
            while (!reader.done) {
                if (reader.take(84) || reader.take(116)) {
                    if (inTime) throw invalid("ISO 8601 duration: " + text);
                    inTime = true;
                    continue;
                }

                let whole = 0;
                let digits = 0;
                while (reader.peek() >= 48 && reader.peek() <= 57) {
                    whole = whole * 10 + (reader.peek() - 48);
                    reader.at++;
                    digits++;
                }

                let fraction = 0;
                let fractionDigits = 0;
                if (reader.take(46) || reader.take(44)) {
                    while (reader.peek() >= 48 && reader.peek() <= 57) {
                        if (fractionDigits < 9) {
                            fraction = fraction * 10 + (reader.peek() - 48);
                            fractionDigits++;
                        }

                        reader.at++;
                    }
                }

                if (digits == 0) throw invalid("ISO 8601 duration: " + text);
                const designator = reader.peek() | 32;
                reader.at++;
                let unit = -1;
                if (!inTime && designator == 121) unit = YEARS;
                else if (!inTime && designator == 109) unit = MONTHS;
                else if (!inTime && designator == 119) unit = WEEKS;
                else if (!inTime && designator == 100) unit = DAYS;
                else if (inTime && designator == 104) unit = HOURS;
                else if (inTime && designator == 109) unit = MINUTES;
                else if (inTime && designator == 115) unit = SECONDS;
                if (unit < 0 || unit <= last) throw invalid("ISO 8601 duration: " + text);
                // only seconds take a fraction here
                if (fractionDigits > 0 && unit != SECONDS) throw invalid("ISO 8601 duration: " + text);
                fields[unit] = whole;
                if (unit == SECONDS) {
                    for (let i = fractionDigits; i < 9; i++) fraction = fraction * 10;
                    fields[7] = Math.floor(fraction / 1000000);
                    fields[8] = Math.floor(fraction / 1000) % 1000;
                    fields[9] = fraction % 1000;
                }

                last = unit;
                any = true;
            }

            if (!any) throw invalid("ISO 8601 duration: " + text);
            return new Duration(fields[0] * sign, fields[1] * sign, fields[2] * sign, fields[3] * sign,
                fields[4] * sign, fields[5] * sign, fields[6] * sign, fields[7] * sign, fields[8] * sign,
                fields[9] * sign);
        }

        // by length: a Duration with years, months or weeks has none, and is a RangeError
        public static compare(one: Duration, two: Duration): int {
            return one.span().compare(two.span());
        }

        public get years(): number { return this.fields[0]; }
        public get months(): number { return this.fields[1]; }
        public get weeks(): number { return this.fields[2]; }
        public get days(): number { return this.fields[3]; }
        public get hours(): number { return this.fields[4]; }
        public get minutes(): number { return this.fields[5]; }
        public get seconds(): number { return this.fields[6]; }
        public get milliseconds(): number { return this.fields[7]; }
        public get microseconds(): number { return this.fields[8]; }
        public get nanoseconds(): number { return this.fields[9]; }

        public get sign(): int {
            for (let i = 0; i < 10; i++) {
                if (this.fields[i] < 0) return -1;
                if (this.fields[i] > 0) return 1;
            }

            return 0;
        }

        public get blank(): boolean {
            return this.sign == 0;
        }

        public negated(): Duration {
            const f = this.fields;
            return new Duration(-f[0], -f[1], -f[2], -f[3], -f[4], -f[5], -f[6], -f[7], -f[8], -f[9]);
        }

        // a new Duration either way: under -mm=own one call cannot give back `this` or a new one
        public abs(): Duration {
            if (this.sign < 0) return this.negated();
            const f = this.fields;
            return new Duration(f[0], f[1], f[2], f[3], f[4], f[5], f[6], f[7], f[8], f[9]);
        }

        // the sum, in the larger of the two largest units
        public add(other: Duration): Duration {
            const largest = this.largestUnit() < other.largestUnit() ? this.largestUnit() : other.largestUnit();
            return this.span().plus(other.span()).toDuration(largest < DAYS ? DAYS : largest);
        }

        public subtract(other: Duration): Duration {
            return this.add(other.negated());
        }

        // the length in `unit`, from "day" to "nanosecond", fraction and all
        public total(unit: string): number {
            const u = unitOf(unit);
            if (u < DAYS) throw new RangeError("A year, month or week has no length without a date to count from");
            const span = this.span();
            const perUnit = [SECONDS_PER_DAY, 3600, 60, 1, 0.001, 0.000001, 0.000000001];
            return (span.seconds + span.nanoseconds / NS_PER_SECOND) / perUnit[u - DAYS];
        }

        public toString(): string {
            const sign = this.sign;
            if (sign == 0) return "PT0S";
            const f = this.abs().fields;
            let text: string = sign < 0 ? "-P" : "P";
            if (f[0] != 0) text += f[0] + "Y";
            if (f[1] != 0) text += f[1] + "M";
            if (f[2] != 0) text += f[2] + "W";
            if (f[3] != 0) text += f[3] + "D";
            // the parts of a second go into the seconds, as JavaScript writes them
            const subsecond = new Span(f[6], f[7] * 1000000 + f[8] * 1000 + f[9]);
            const hasSeconds = subsecond.seconds != 0 || subsecond.nanoseconds != 0;
            if (f[4] != 0 || f[5] != 0 || hasSeconds) {
                text += "T";
                if (f[4] != 0) text += f[4] + "H";
                if (f[5] != 0) text += f[5] + "M";
                if (hasSeconds) text += subsecond.seconds + fractionText(subsecond.nanoseconds) + "S";
            }

            return text;
        }

        public toJSON(): string {
            return this.toString();
        }

        // for the classes here: the fields as they are
        public __field(index: int): number {
            return this.fields[index];
        }

        // years, months and weeks refused; a day is 24 hours
        private span(): Span {
            const f = this.fields;
            if (f[0] != 0 || f[1] != 0 || f[2] != 0) {
                throw new RangeError("A year, month or week has no length without a date to count from");
            }

            return new Span(f[3] * SECONDS_PER_DAY + f[4] * 3600 + f[5] * 60 + f[6], f[7] * 1000000 + f[8] * 1000 + f[9]);
        }

        // the index of the first field that is not 0; SECONDS when only parts of a second are
        private largestUnit(): int {
            for (let i = 0; i < 10; i++) {
                if (this.fields[i] != 0) return i < SECONDS ? i : SECONDS;
            }

            return SECONDS;
        }

    }

    // A point in time, to the nanosecond, with no calendar and no time zone: kept as the seconds
    // from 1970-01-01T00:00:00Z and the nanoseconds past them.
    @final
    export class Instant {
        private epochSeconds: number;
        private nanos: number;

        // nanoseconds from 1970-01-01T00:00:00Z
        public constructor(epochNanoseconds: bigint) {
            // in 64 bits throughout: a bigint times an int is an int here
            const billion: bigint = NS_PER_SECOND;
            const rest: bigint = epochNanoseconds % billion;
            const whole: bigint = (epochNanoseconds - rest) / billion;
            const span = new Span(0, rest);
            this.epochSeconds = whole + span.seconds;
            this.nanos = span.nanoseconds;
        }

        public static fromEpochMilliseconds(epochMilliseconds: number): Instant {
            if (!isFinite(epochMilliseconds) || Math.trunc(epochMilliseconds) != epochMilliseconds) {
                throw invalid("epoch milliseconds");
            }

            return Instant.ofSpan(new Span(0, (epochMilliseconds % 1000) * 1000000).plus(new Span(Math.trunc(epochMilliseconds / 1000), 0)));
        }

        public static fromEpochNanoseconds(epochNanoseconds: bigint): Instant {
            return new Instant(epochNanoseconds);
        }

        // a date and time with Z or an offset, as 2024-03-15T12:30:00Z or 2024-03-15T14:30+02:00
        public static from(text: string): Instant {
            const reader = new IsoReader(text);
            const p = reader.dateTime();
            const offset = reader.offset();
            reader.end();
            checkDate(p[0], p[1], p[2]);
            checkTime(p[3], p[4], p[5], 0, 0, 0);
            const seconds = epochDays(p[0], p[1], p[2]) * SECONDS_PER_DAY + p[3] * 3600 + p[4] * 60 + p[5] - offset;
            return Instant.ofSpan(new Span(seconds, p[6]));
        }

        public static compare(one: Instant, two: Instant): int {
            return one.span().compare(two.span());
        }

        public get epochMilliseconds(): number {
            return this.epochSeconds * 1000 + Math.floor(this.nanos / 1000000);
        }

        public get epochNanoseconds(): bigint {
            const billion: bigint = NS_PER_SECOND;
            const seconds: bigint = this.epochSeconds;
            const nanos: bigint = this.nanos;
            return seconds * billion + nanos;
        }

        // hours and smaller only: a day is not always 24 hours, so days and larger are a RangeError
        public add(duration: Duration): Instant {
            if (duration.__field(YEARS) != 0 || duration.__field(MONTHS) != 0 || duration.__field(WEEKS) != 0
                || duration.__field(DAYS) != 0) {
                throw new RangeError("An Instant takes hours and smaller units only");
            }

            return Instant.ofSpan(this.span().plus(Instant.spanOf(duration)));
        }

        public subtract(duration: Duration): Instant {
            return this.add(duration.negated());
        }

        // from this one to `other`, in seconds and smaller
        public until(other: Instant): Duration {
            return other.span().minus(this.span()).toDuration(SECONDS);
        }

        public since(other: Instant): Duration {
            return this.span().minus(other.span()).toDuration(SECONDS);
        }

        public equals(other: Instant): boolean {
            return this.epochSeconds == other.epochSeconds && this.nanos == other.nanos;
        }

        // in UTC, as 2024-03-15T12:30:00.5Z
        public toString(): string {
            const days = Math.floor(this.epochSeconds / SECONDS_PER_DAY);
            const rest = this.epochSeconds - days * SECONDS_PER_DAY;
            const date = dateOfEpochDays(<int>days);
            return date.toString() + "T" + timeText(<int>Math.floor(rest / 3600), <int>(Math.floor(rest / 60) % 60), <int>(rest % 60), this.nanos) + "Z";
        }

        public toJSON(): string {
            return this.toString();
        }

        private span(): Span {
            return new Span(this.epochSeconds, this.nanos);
        }

        private static ofSpan(span: Span): Instant {
            const instant = new Instant(0);
            instant.epochSeconds = span.seconds;
            instant.nanos = span.nanoseconds;
            return instant;
        }

        private static spanOf(duration: Duration): Span {
            return new Span(duration.__field(HOURS) * 3600 + duration.__field(MINUTES) * 60 + duration.__field(SECONDS),
                duration.__field(7) * 1000000 + duration.__field(8) * 1000 + duration.__field(9));
        }
    }

    // A date in the ISO 8601 calendar, with no time and no time zone.
    @final
    export class PlainDate {
        private isoYear: int;
        private isoMonth: int;
        private isoDay: int;

        public constructor(year: int, month: int, day: int) {
            checkDate(year, month, day);
            this.isoYear = year;
            this.isoMonth = month;
            this.isoDay = day;
        }

        // YYYY-MM-DD; the time of a date and time is ignored
        public static from(text: string): PlainDate {
            const reader = new IsoReader(text);
            const p = reader.dateTime();
            if (reader.peek() == 90 || reader.peek() == 122) throw invalid("PlainDate string: " + text);
            reader.end();
            return new PlainDate(p[0], p[1], p[2]);
        }

        public static compare(one: PlainDate, two: PlainDate): int {
            const d = one.__epochDays() - two.__epochDays();
            return d < 0 ? -1 : d > 0 ? 1 : 0;
        }

        public get year(): int { return this.isoYear; }
        public get month(): int { return this.isoMonth; }
        public get day(): int { return this.isoDay; }

        public get monthCode(): string {
            return "M" + pad(this.isoMonth, 2);
        }

        public get calendarId(): string {
            return "iso8601";
        }

        // 1 for Monday to 7 for Sunday
        public get dayOfWeek(): int {
            const d = (this.__epochDays() + 3) % 7;
            return <int>(d < 0 ? d + 8 : d + 1);
        }

        public get dayOfYear(): int {
            return this.__epochDays() - epochDays(this.isoYear, 1, 1) + 1;
        }

        public get daysInMonth(): int {
            return daysInMonthOf(this.isoYear, this.isoMonth);
        }

        public get daysInYear(): int {
            return isLeapYear(this.isoYear) ? 366 : 365;
        }

        public get daysInWeek(): int {
            return 7;
        }

        public get monthsInYear(): int {
            return 12;
        }

        public get inLeapYear(): boolean {
            return isLeapYear(this.isoYear);
        }

        // Years and months first, a day past the month's end moved back to its last, then weeks and
        // days; whole days of the time units count too, and the rest of them is dropped.
        public add(duration: Duration): PlainDate {
            let year = this.isoYear + duration.__field(YEARS);
            let month = this.isoMonth + duration.__field(MONTHS);
            year = year + Math.floor((month - 1) / 12);
            month = ((month - 1) % 12 + 12) % 12 + 1;
            let day = this.isoDay;
            const last = daysInMonthOf(<int>year, <int>month);
            if (day > last) day = last;
            const timeSeconds = duration.__field(HOURS) * 3600 + duration.__field(MINUTES) * 60 + duration.__field(SECONDS)
                + Math.trunc((duration.__field(7) * 1000000 + duration.__field(8) * 1000 + duration.__field(9)) / NS_PER_SECOND);
            const days = duration.__field(WEEKS) * 7 + duration.__field(DAYS) + Math.trunc(timeSeconds / SECONDS_PER_DAY);
            return dateOfEpochDays(<int>(epochDays(<int>year, <int>month, day) + days));
        }

        public subtract(duration: Duration): PlainDate {
            return this.add(duration.negated());
        }

        // from this date to `other`, in days
        public until(other: PlainDate): Duration {
            return new Duration(0, 0, 0, other.__epochDays() - this.__epochDays());
        }

        public since(other: PlainDate): Duration {
            return new Duration(0, 0, 0, this.__epochDays() - other.__epochDays());
        }

        // a copy with the fields given replaced
        public with(fields: { year?: int, month?: int, day?: int }): PlainDate {
            const year = fields.year != undefined ? fields.year : this.isoYear;
            const month = fields.month != undefined ? fields.month : this.isoMonth;
            let day = fields.day != undefined ? fields.day : this.isoDay;
            if (month >= 1 && month <= 12 && day > daysInMonthOf(year, month)) day = daysInMonthOf(year, month);
            return new PlainDate(year, month, day);
        }

        public equals(other: PlainDate): boolean {
            return this.isoYear == other.isoYear && this.isoMonth == other.isoMonth && this.isoDay == other.isoDay;
        }

        public toPlainDateTime(time?: PlainTime): PlainDateTime {
            if (time == undefined) {
                return new PlainDateTime(this.isoYear, this.isoMonth, this.isoDay);
            }

            return new PlainDateTime(this.isoYear, this.isoMonth, this.isoDay, time.hour, time.minute, time.second,
                time.millisecond, time.microsecond, time.nanosecond);
        }

        public toString(): string {
            return yearText(this.isoYear) + "-" + pad(this.isoMonth, 2) + "-" + pad(this.isoDay, 2);
        }

        public toJSON(): string {
            return this.toString();
        }

        // for the classes here: the days from 1970-01-01
        public __epochDays(): int {
            return epochDays(this.isoYear, this.isoMonth, this.isoDay);
        }
    }

    // A time of day, to the nanosecond, with no date and no time zone.
    @final
    export class PlainTime {
        private parts: int[];

        public constructor(hour = 0, minute = 0, second = 0, millisecond = 0, microsecond = 0, nanosecond = 0) {
            checkTime(hour, minute, second, millisecond, microsecond, nanosecond);
            this.parts = [hour, minute, second, millisecond, microsecond, nanosecond];
        }

        // HH:MM[:SS[.fffffffff]], alone or after a date and "T"
        public static from(text: string): PlainTime {
            const reader = new IsoReader(text);
            let p: int[];
            if (text.length > 2 && text.charCodeAt(2) == 58) {
                p = reader.time();
            } else {
                const all = reader.dateTime();
                p = [all[3], all[4], all[5], all[6]];
            }

            reader.end();
            return new PlainTime(p[0], p[1], p[2], <int>Math.floor(p[3] / 1000000), <int>(Math.floor(p[3] / 1000) % 1000), p[3] % 1000);
        }

        public static compare(one: PlainTime, two: PlainTime): int {
            return spanOfTime(one).compare(spanOfTime(two));
        }

        public get hour(): int { return this.parts[0]; }
        public get minute(): int { return this.parts[1]; }
        public get second(): int { return this.parts[2]; }
        public get millisecond(): int { return this.parts[3]; }
        public get microsecond(): int { return this.parts[4]; }
        public get nanosecond(): int { return this.parts[5]; }

        // around the clock: what passes midnight starts the day again
        public add(duration: Duration): PlainTime {
            const span = spanOfTime(this).plus(new Span(duration.__field(DAYS) * SECONDS_PER_DAY + duration.__field(HOURS) * 3600
                + duration.__field(MINUTES) * 60 + duration.__field(SECONDS),
                duration.__field(7) * 1000000 + duration.__field(8) * 1000 + duration.__field(9)));
            const seconds = span.seconds - Math.floor(span.seconds / SECONDS_PER_DAY) * SECONDS_PER_DAY;
            return PlainTime.ofSpan(new Span(seconds, span.nanoseconds));
        }

        public subtract(duration: Duration): PlainTime {
            return this.add(duration.negated());
        }

        // from this time to `other`, in hours and smaller
        public until(other: PlainTime): Duration {
            return spanOfTime(other).minus(spanOfTime(this)).toDuration(HOURS);
        }

        public since(other: PlainTime): Duration {
            return spanOfTime(this).minus(spanOfTime(other)).toDuration(HOURS);
        }

        // a copy with the fields given replaced
        public with(fields: { hour?: int, minute?: int, second?: int, millisecond?: int, microsecond?: int, nanosecond?: int }): PlainTime {
            return new PlainTime(
                fields.hour != undefined ? fields.hour : this.parts[0],
                fields.minute != undefined ? fields.minute : this.parts[1],
                fields.second != undefined ? fields.second : this.parts[2],
                fields.millisecond != undefined ? fields.millisecond : this.parts[3],
                fields.microsecond != undefined ? fields.microsecond : this.parts[4],
                fields.nanosecond != undefined ? fields.nanosecond : this.parts[5]);
        }

        public equals(other: PlainTime): boolean {
            return PlainTime.compare(this, other) == 0;
        }

        public toString(): string {
            const p = this.parts;
            return timeText(p[0], p[1], p[2], p[3] * 1000000 + p[4] * 1000 + p[5]);
        }

        public toJSON(): string {
            return this.toString();
        }

        private static ofSpan(span: Span): PlainTime {
            const s = span.seconds;
            const n = span.nanoseconds;
            return new PlainTime(<int>Math.floor(s / 3600), <int>(Math.floor(s / 60) % 60), <int>(s % 60),
                <int>Math.floor(n / 1000000), <int>(Math.floor(n / 1000) % 1000), <int>(n % 1000));
        }
    }

    // the seconds since midnight and the nanoseconds past them
    function spanOfTime(time: PlainTime): Span {
        return new Span(time.hour * 3600 + time.minute * 60 + time.second,
            time.millisecond * 1000000 + time.microsecond * 1000 + time.nanosecond);
    }

    // A date and a time of day in the ISO 8601 calendar, with no time zone.
    @final
    export class PlainDateTime {
        private date: PlainDate;
        private time: PlainTime;

        public constructor(year: int, month: int, day: int, hour = 0, minute = 0, second = 0, millisecond = 0,
            microsecond = 0, nanosecond = 0) {
            this.date = new PlainDate(year, month, day);
            this.time = new PlainTime(hour, minute, second, millisecond, microsecond, nanosecond);
        }

        // YYYY-MM-DD[THH:MM[:SS[.fffffffff]]]
        public static from(text: string): PlainDateTime {
            const reader = new IsoReader(text);
            const p = reader.dateTime();
            if (reader.peek() == 90 || reader.peek() == 122) throw invalid("PlainDateTime string: " + text);
            reader.end();
            return new PlainDateTime(p[0], p[1], p[2], p[3], p[4], p[5], <int>Math.floor(p[6] / 1000000),
                <int>(Math.floor(p[6] / 1000) % 1000), p[6] % 1000);
        }

        public static compare(one: PlainDateTime, two: PlainDateTime): int {
            return one.span().compare(two.span());
        }

        public get year(): int { return this.date.year; }
        public get month(): int { return this.date.month; }
        public get day(): int { return this.date.day; }
        public get hour(): int { return this.time.hour; }
        public get minute(): int { return this.time.minute; }
        public get second(): int { return this.time.second; }
        public get millisecond(): int { return this.time.millisecond; }
        public get microsecond(): int { return this.time.microsecond; }
        public get nanosecond(): int { return this.time.nanosecond; }
        public get monthCode(): string { return this.date.monthCode; }
        public get calendarId(): string { return "iso8601"; }
        public get dayOfWeek(): int { return this.date.dayOfWeek; }
        public get dayOfYear(): int { return this.date.dayOfYear; }
        public get daysInMonth(): int { return this.date.daysInMonth; }
        public get daysInYear(): int { return this.date.daysInYear; }
        public get inLeapYear(): boolean { return this.date.inLeapYear; }

        // the time units first, whole days of them carried into the date, then the date's
        public add(duration: Duration): PlainDateTime {
            const time = spanOfTime(this.time).plus(new Span(duration.__field(HOURS) * 3600 + duration.__field(MINUTES) * 60
                + duration.__field(SECONDS), duration.__field(7) * 1000000 + duration.__field(8) * 1000 + duration.__field(9)));
            const carry = Math.floor(time.seconds / SECONDS_PER_DAY);
            const date = this.date.add(new Duration(duration.__field(YEARS), duration.__field(MONTHS), duration.__field(WEEKS),
                duration.__field(DAYS) + carry));
            return PlainDateTime.of(date, new Span(time.seconds - carry * SECONDS_PER_DAY, time.nanoseconds));
        }

        public subtract(duration: Duration): PlainDateTime {
            return this.add(duration.negated());
        }

        // from this one to `other`, in days and smaller
        public until(other: PlainDateTime): Duration {
            return other.span().minus(this.span()).toDuration(DAYS);
        }

        public since(other: PlainDateTime): Duration {
            return this.span().minus(other.span()).toDuration(DAYS);
        }

        // a copy with the fields given replaced
        public with(fields: { year?: int, month?: int, day?: int, hour?: int, minute?: int, second?: int,
            millisecond?: int, microsecond?: int, nanosecond?: int }): PlainDateTime {
            const year = fields.year != undefined ? fields.year : this.date.year;
            const month = fields.month != undefined ? fields.month : this.date.month;
            let day = fields.day != undefined ? fields.day : this.date.day;
            if (month >= 1 && month <= 12 && day > daysInMonthOf(year, month)) day = daysInMonthOf(year, month);
            return new PlainDateTime(year, month, day,
                fields.hour != undefined ? fields.hour : this.time.hour,
                fields.minute != undefined ? fields.minute : this.time.minute,
                fields.second != undefined ? fields.second : this.time.second,
                fields.millisecond != undefined ? fields.millisecond : this.time.millisecond,
                fields.microsecond != undefined ? fields.microsecond : this.time.microsecond,
                fields.nanosecond != undefined ? fields.nanosecond : this.time.nanosecond);
        }

        public equals(other: PlainDateTime): boolean {
            return this.date.equals(other.date) && this.time.equals(other.time);
        }

        public toPlainDate(): PlainDate {
            return new PlainDate(this.date.year, this.date.month, this.date.day);
        }

        public toPlainTime(): PlainTime {
            return new PlainTime(this.time.hour, this.time.minute, this.time.second, this.time.millisecond,
                this.time.microsecond, this.time.nanosecond);
        }

        public toString(): string {
            return this.date.toString() + "T" + this.time.toString();
        }

        public toJSON(): string {
            return this.toString();
        }

        // the seconds from 1970-01-01T00:00 and the nanoseconds past them
        private span(): Span {
            const time = spanOfTime(this.time);
            return new Span(this.date.__epochDays() * SECONDS_PER_DAY + time.seconds, time.nanoseconds);
        }

        private static of(date: PlainDate, time: Span): PlainDateTime {
            const s = time.seconds;
            const n = time.nanoseconds;
            return new PlainDateTime(date.year, date.month, date.day, <int>Math.floor(s / 3600), <int>(Math.floor(s / 60) % 60),
                <int>(s % 60), <int>Math.floor(n / 1000000), <int>(Math.floor(n / 1000) % 1000), <int>(n % 1000));
        }
    }

    // the present, to the millisecond, as the system's clock gives it; the plain ones at the system's
    // present offset from UTC
    export namespace Now {
        export function instant(): Temporal.Instant {
            return Temporal.Instant.fromEpochMilliseconds(Date.now());
        }

        export function plainDateTimeISO(): Temporal.PlainDateTime {
            const now = Date.now();
            const local = now - new Date(now).getTimezoneOffset() * 60000;
            const days = Math.floor(local / 86400000);
            const ms = local - days * 86400000;
            const date = new Temporal.PlainDate(1970, 1, 1).add(new Temporal.Duration(0, 0, 0, days));
            return date.toPlainDateTime(new Temporal.PlainTime(<int>Math.floor(ms / 3600000),
                <int>(Math.floor(ms / 60000) % 60), <int>(Math.floor(ms / 1000) % 60), <int>(ms % 1000)));
        }

        export function plainDateISO(): Temporal.PlainDate {
            return plainDateTimeISO().toPlainDate();
        }

        export function plainTimeISO(): Temporal.PlainTime {
            return plainDateTimeISO().toPlainTime();
        }
    }
}

// JSX. A .tsx file's elements are calls of `h`, the default JSX factory, unless the file names another one
// (`/** @jsx f */`, "jsxFactory", --jsx-factory); where the program declares no `h` of its own the compiler
// calls the library's, __jsx_h (lib.generics.ts), and `<>...</>` is __jsx_Fragment. An element is a JsxElement:
// its tag, its attributes as written (`props`, null when it has none) and its children, flattened
// (an array is its items) and without null, undefined and booleans (`{cond && <b />}`), as React
// leaves them out. `toString()` (so print(e), String(e), `${e}`) is the element as HTML.
export class JsxElement {
    // `tag` "" is a fragment (`<>...</>`): its children alone
    @keeps("tag", "props", "children")
    public constructor(public tag: string, public props: any, public children: any[]) {
    }

    public toString(): string {
        let html = "";
        const tag = this.tag;
        if (tag != "") {
            html += "<" + tag;
            // -mm=own reads no keys of an `any` (and the compiler refuses the library's factory there)
            const props = this.props;
            if (props != null) {
                if (__MEMORY_MODEL__ == "own") {
                    throw new TypeError("the attributes of a JSX element can't be read under -mm=own");
                } else {
                    for (const name in props) {
                        html += __jsxAttribute(name, props[name]);
                    }
                }
            }

            html += ">";
            if (__jsxIsVoid(tag)) {
                return html;
            }
        }

        for (const child of this.children) {
            html += typeof child == "string" ? __jsxEscape(<string>child, false) : String(child);
        }

        if (tag != "") {
            html += "</" + tag + ">";
        }

        return html;
    }
}

// The objects Object.freeze froze whose fields are fixed (an object literal's, a class's): the compiler asks
// __object_is_frozen for Object.isFrozen, and before a write to a field of such an object in a program that freezes
// one, which then throws a TypeError (TypeScriptCompiler#1787). Few are frozen: a list is enough.
const __frozenObjects: Opaque[] = [];

export function __object_freeze(o: Opaque): void {
    if (!__object_is_frozen(o)) {
        __frozenObjects.push(o);
    }
}

export function __object_is_frozen(o: Opaque): boolean {
    for (const frozen of __frozenObjects) {
        if (frozen == o) {
            return true;
        }
    }

    return false;
}

// `<>...</>`'s tag where the program declares no `Fragment`: its children alone (a fragment has no
// attributes: `props` is null)
@keeps("children")
export function __jsx_Fragment(props: null, children: any[]): JsxElement {
    return new JsxElement("", null, children);
}

// ` name="value"`; nothing for null, undefined and false, the name alone for true. React's className
// and htmlFor are HTML's class and for.
function __jsxAttribute(name: string, value: any): string {
    if (value == null || value === false) {
        return "";
    }

    const html = name == "className" ? "class" : name == "htmlFor" ? "for" : name;
    if (value === true) {
        return " " + html;
    }

    return " " + html + "=\"" + __jsxEscape(String(value), true) + "\"";
}

// the elements HTML writes without an end tag
function __jsxIsVoid(tag: string): boolean {
    switch (tag) {
        case "area":
        case "base":
        case "br":
        case "col":
        case "embed":
        case "hr":
        case "img":
        case "input":
        case "link":
        case "meta":
        case "source":
        case "track":
        case "wbr":
            return true;
    }

    return false;
}

// text as HTML: & < > escaped, and " too in an attribute's value
function __jsxEscape(text: string, attribute: boolean): string {
    let html = "";
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        if (c == 38 /* & */) {
            html += "&amp;";
        } else if (c == 60 /* < */) {
            html += "&lt;";
        } else if (c == 62 /* > */) {
            html += "&gt;";
        } else if (attribute && c == 34 /* " */) {
            html += "&quot;";
        } else {
            html += text[i];
        }
    }

    return html;
}
