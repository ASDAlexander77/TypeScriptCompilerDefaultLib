#include <ctime>
#include <chrono>
#include <cstring>
#include <string>

#include "tslang_export.h"

// Date.parse, as JavaScript's engines read a date (#246): the ISO form of ECMAScript first, exactly, and any other text by
// parts - numbers, names of months and zones, `:` after a part of the time - in the order they stand. The text was tried
// against 45 formats through std::get_time: a month and a day the other way round (`1/2/2024` was the 1st of February),
// no `T03:04` without seconds, no HTTP date, anything after a time taken for right, and 2 us a call.
namespace
{

// no date: outside JavaScript's (lib.ts, __isInvalidTime)
constexpr long long NO_TIME = -8640000000000001LL;
constexpr int NONE = 0x7fffffff;

long long days_of(long long year, int month, long long day)
{
    // (month from 1; by arithmetic, for any year)
    year -= month <= 2 ? 1 : 0;
    auto era = (year >= 0 ? year : year - 399) / 400;
    auto year_of_era = year - era * 400;
    auto day_of_year = (153 * (month > 2 ? month - 3 : month + 9) + 2) / 5 + day - 1;
    return era * 146097 + year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year - 719468;
}

bool between(int value, int from, int to)
{
    return value >= from && value <= to;
}

enum class Kind
{
    End,
    Number,
    Symbol,
    Space,
    Month,
    AmPm,
    Zone,
    TimeSeparator,
    Word,
    Unknown
};

struct Token
{
    Kind kind;
    int length;
    int value;

    bool isSymbol(char c) const
    {
        return kind == Kind::Symbol && value == c;
    }

    bool isSign() const
    {
        return isSymbol('+') || isSymbol('-');
    }

    bool isDigits(int count) const
    {
        return kind == Kind::Number && length == count;
    }

    // `Z`
    bool isZ() const
    {
        return kind == Kind::Zone && value == 0 && length == 1;
    }
};

class Scanner
{
    const char *at;
    Token ahead;

    static bool isDigit(char c)
    {
        return c >= '0' && c <= '9';
    }

    static bool isSpace(char c)
    {
        return c == ' ' || (c >= '\t' && c <= '\r');
    }

    Token word()
    {
        char prefix[3] = {};
        auto length = 0;
        // (letters and all above them, a letter of UTF-8 too)
        for (; static_cast<unsigned char>(*at) >= 'A'; at++, length++)
        {
            if (length < 3)
            {
                prefix[length] = *at >= 'A' && *at <= 'Z' ? static_cast<char>(*at + 32) : *at;
            }
        }

        static const struct
        {
            char name[4];
            Kind kind;
            int value;
        } names[] = {
            {"jan", Kind::Month, 1},  {"feb", Kind::Month, 2},  {"mar", Kind::Month, 3},  {"apr", Kind::Month, 4},
            {"may", Kind::Month, 5},  {"jun", Kind::Month, 6},  {"jul", Kind::Month, 7},  {"aug", Kind::Month, 8},
            {"sep", Kind::Month, 9},  {"oct", Kind::Month, 10}, {"nov", Kind::Month, 11}, {"dec", Kind::Month, 12},
            {"am", Kind::AmPm, 0},    {"pm", Kind::AmPm, 12},   {"ut", Kind::Zone, 0},    {"utc", Kind::Zone, 0},
            {"z", Kind::Zone, 0},     {"gmt", Kind::Zone, 0},   {"cdt", Kind::Zone, -5},  {"cst", Kind::Zone, -6},
            {"edt", Kind::Zone, -4},  {"est", Kind::Zone, -5},  {"mdt", Kind::Zone, -6},  {"mst", Kind::Zone, -7},
            {"pdt", Kind::Zone, -7},  {"pst", Kind::Zone, -8},  {"t", Kind::TimeSeparator, 0},
        };

        for (auto &name : names)
        {
            // (a month by its first three letters, any other whole)
            if (std::memcmp(prefix, name.name, 3) == 0 && (length <= 3 || name.kind == Kind::Month))
            {
                return {name.kind, length, name.value};
            }
        }

        return {Kind::Word, length, 0};
    }

    Token scan()
    {
        auto c = *at;
        if (c == '\0')
        {
            return {Kind::End, 0, 0};
        }

        if (isDigit(c))
        {
            // (nine digits that count: what follows them is left out, its length is not)
            auto start = at;
            auto value = 0;
            auto counted = 0;
            for (; *at == '0'; at++)
            {
            }

            for (; isDigit(*at); at++)
            {
                if (counted < 9)
                {
                    value = value * 10 + (*at - '0');
                    counted++;
                }
            }

            return {Kind::Number, static_cast<int>(at - start), value};
        }

        if (c == ':' || c == '-' || c == '+' || c == '.' || c == ')')
        {
            at++;
            return {Kind::Symbol, 1, c};
        }

        if (static_cast<unsigned char>(c) >= 'A')
        {
            return word();
        }

        if (isSpace(c))
        {
            auto start = at;
            for (; isSpace(*at); at++)
            {
            }

            return {Kind::Space, static_cast<int>(at - start), 0};
        }

        if (c == '(')
        {
            // what stands in parentheses is left out, as is what is never closed
            auto depth = 0;
            do
            {
                depth += *at == '(' ? 1 : *at == ')' ? -1 : 0;
                at++;
            } while (depth > 0 && *at != '\0');

            return {Kind::Unknown, 0, 0};
        }

        at++;
        return {Kind::Unknown, 1, 0};
    }

  public:
    explicit Scanner(const char *text) : at(text), ahead{}
    {
        ahead = scan();
    }

    const Token &peek() const
    {
        return ahead;
    }

    Token next()
    {
        auto token = ahead;
        ahead = scan();
        return token;
    }

    bool skip(char symbol)
    {
        if (!ahead.isSymbol(symbol))
        {
            return false;
        }

        next();
        return true;
    }
};

// the digits after the point of the seconds: the first three count
int milliseconds_of(const Token &token)
{
    auto value = token.value;
    auto length = token.length > 9 ? 9 : token.length;
    for (; length < 3; length++)
    {
        value *= 10;
    }

    for (; length > 3; length--)
    {
        value /= 10;
    }

    return value;
}

struct DateParts
{
    int parts[3];
    int count = 0;
    int month = NONE;
    bool iso = false;

    bool add(int value)
    {
        if (count == 3)
        {
            return false;
        }

        parts[count++] = value;
        return true;
    }

    bool read(long long &days) const
    {
        if (count == 0)
        {
            return false;
        }

        // (a part that is not there is 1)
        int first = parts[0], second = count > 1 ? parts[1] : 1, third = count > 2 ? parts[2] : 1;
        int year = 0, monthOfYear = month, day;
        if (month == NONE)
        {
            if (iso || !between(first, 1, 31))
            {
                year = first;
                monthOfYear = second;
                day = third;
            }
            else
            {
                monthOfYear = first;
                day = second;
                year = third;
            }
        }
        else if (!between(first, 1, 31))
        {
            year = first;
            day = second;
        }
        else
        {
            day = first;
            year = second;
        }

        if (!iso)
        {
            year += between(year, 0, 49) ? 2000 : between(year, 50, 99) ? 1900 : 0;
        }

        if (!between(monthOfYear, 1, 12) || !between(day, 1, 31))
        {
            return false;
        }

        days = days_of(year, monthOfYear, day);
        return true;
    }
};

struct TimeParts
{
    int parts[4] = {0, 0, 0, 0};
    int count = 0;
    int halfOfDay = NONE;

    bool add(int value)
    {
        if (count == 4)
        {
            return false;
        }

        parts[count++] = value;
        return true;
    }

    void addLast(int value)
    {
        add(value);
        count = 4;
    }

    bool expects(int value) const
    {
        return ((count == 1 || count == 2) && between(value, 0, 59)) || (count == 3 && between(value, 0, 999));
    }

    bool read(long long &milliseconds) const
    {
        auto hour = parts[0];
        if (halfOfDay != NONE)
        {
            if (!between(hour, 0, 12))
            {
                return false;
            }

            hour = hour % 12 + halfOfDay;
        }

        auto valid = between(hour, 0, 23) && between(parts[1], 0, 59) && between(parts[2], 0, 59) && between(parts[3], 0, 999);
        // (the end of the day)
        if (!valid && (hour != 24 || parts[1] != 0 || parts[2] != 0 || parts[3] != 0))
        {
            return false;
        }

        milliseconds = ((hour * 60LL + parts[1]) * 60 + parts[2]) * 1000 + parts[3];
        return true;
    }
};

struct ZoneParts
{
    int sign = NONE;
    int hour = NONE;
    int minute = NONE;

    void set(int hours)
    {
        sign = hours < 0 ? -1 : 1;
        hour = hours < 0 ? -hours : hours;
        minute = 0;
    }

    bool isUtc() const
    {
        return hour == 0 && minute == 0;
    }

    bool isEmpty() const
    {
        return sign == NONE;
    }

    bool expects(int value) const
    {
        return hour != NONE && minute == NONE && between(value, 0, 59);
    }

    long long seconds() const
    {
        return sign * ((hour == NONE ? 0 : hour) * 3600LL + (minute == NONE ? 0 : minute) * 60LL);
    }
};

enum class Iso
{
    Whole,
    // some of the date, then something else: read on by parts, from `rest`
    Other,
    // a time that is wrong: no date at all
    Wrong
};

// [+-YY]YYYY[-MM[-DD]][THH:mm[:ss[.sss]][Z|+-HH:mm]], alone in the text
Iso read_iso(Scanner &scanner, DateParts &date, TimeParts &time, ZoneParts &zone, Token &rest)
{
    if (scanner.peek().isSign())
    {
        rest = scanner.next();
        auto sign = rest.isSymbol('-') ? -1 : 1;
        if (!scanner.peek().isDigits(6) || (sign < 0 && scanner.peek().value == 0))
        {
            return Iso::Other;
        }

        date.add(sign * scanner.next().value);
    }
    else if (scanner.peek().isDigits(4))
    {
        date.add(scanner.next().value);
    }
    else
    {
        rest = scanner.next();
        return Iso::Other;
    }

    if (scanner.skip('-'))
    {
        if (!scanner.peek().isDigits(2) || !between(scanner.peek().value, 1, 12))
        {
            rest = scanner.next();
            return Iso::Other;
        }

        date.add(scanner.next().value);
        if (scanner.skip('-'))
        {
            if (!scanner.peek().isDigits(2) || !between(scanner.peek().value, 1, 31))
            {
                rest = scanner.next();
                return Iso::Other;
            }

            date.add(scanner.next().value);
        }
    }

    if (scanner.peek().kind != Kind::TimeSeparator)
    {
        if (scanner.peek().kind != Kind::End)
        {
            rest = scanner.next();
            return Iso::Other;
        }

        // (a date alone is UTC, a time with no zone is local)
        zone.set(0);
        date.iso = true;
        return Iso::Whole;
    }

    scanner.next();
    auto two = [&](int to) { return scanner.peek().isDigits(2) && between(scanner.peek().value, 0, to); };
    if (!two(24))
    {
        return Iso::Wrong;
    }

    auto isEnd = scanner.peek().value == 24;
    time.add(scanner.next().value);
    if (!scanner.skip(':') || !two(isEnd ? 0 : 59))
    {
        return Iso::Wrong;
    }

    time.add(scanner.next().value);
    if (scanner.skip(':'))
    {
        if (!two(isEnd ? 0 : 59))
        {
            return Iso::Wrong;
        }

        time.add(scanner.next().value);
        if (scanner.skip('.'))
        {
            if (scanner.peek().kind != Kind::Number || (isEnd && scanner.peek().value > 0))
            {
                return Iso::Wrong;
            }

            time.add(milliseconds_of(scanner.next()));
        }
    }

    if (scanner.peek().isZ())
    {
        scanner.next();
        zone.set(0);
    }
    else if (scanner.peek().isSign())
    {
        zone.sign = scanner.next().isSymbol('-') ? -1 : 1;
        if (scanner.peek().isDigits(4))
        {
            auto value = scanner.next().value;
            zone.hour = value / 100;
            zone.minute = value % 100;
            if (zone.hour > 23 || zone.minute > 59)
            {
                return Iso::Wrong;
            }
        }
        else
        {
            if (!two(23))
            {
                return Iso::Wrong;
            }

            zone.hour = scanner.next().value;
            if (!scanner.skip(':') || !two(59))
            {
                return Iso::Wrong;
            }

            zone.minute = scanner.next().value;
        }
    }

    date.iso = true;
    return scanner.peek().kind == Kind::End ? Iso::Whole : Iso::Wrong;
}

// the parts in the order they stand, from `token`
bool read_parts(Scanner &scanner, Token token, DateParts &date, TimeParts &time, ZoneParts &zone)
{
    auto anyNumber = date.count > 0;
    for (; token.kind != Kind::End; token = scanner.next())
    {
        if (token.kind == Kind::Number)
        {
            anyNumber = true;
            auto n = token.value;
            if (scanner.skip(':'))
            {
                if (scanner.skip(':'))
                {
                    // `n::`
                    if (time.count > 0)
                    {
                        return false;
                    }

                    time.add(n);
                    time.add(0);
                }
                else
                {
                    if (!time.add(n))
                    {
                        return false;
                    }

                    scanner.skip('.');
                }
            }
            else if (scanner.peek().isSymbol('.') && time.expects(n))
            {
                scanner.next();
                time.add(n);
                if (scanner.peek().kind != Kind::Number)
                {
                    return false;
                }

                time.addLast(milliseconds_of(scanner.next()));
            }
            else
            {
                scanner.skip('.');
                if (zone.expects(n))
                {
                    zone.minute = n;
                }
                else if (time.expects(n))
                {
                    time.addLast(n);
                    auto &peek = scanner.peek();
                    if (peek.kind != Kind::End && peek.kind != Kind::Space && !peek.isZ() && !peek.isSign())
                    {
                        return false;
                    }
                }
                else
                {
                    if (!date.add(n))
                    {
                        return false;
                    }

                    scanner.skip('-');
                }
            }
        }
        else if (token.kind == Kind::Month || token.kind == Kind::AmPm || token.kind == Kind::Zone ||
                 token.kind == Kind::TimeSeparator || token.kind == Kind::Word)
        {
            if (token.kind == Kind::AmPm && time.count > 0)
            {
                time.halfOfDay = token.value;
            }
            else if (token.kind == Kind::Month)
            {
                date.month = token.value;
                scanner.skip('-');
            }
            else if (token.kind == Kind::Zone && anyNumber)
            {
                zone.set(token.value);
            }
            else if (anyNumber || scanner.peek().kind == Kind::Number)
            {
                // (a word that says nothing may stand in front of the first number, apart from it: a day's name)
                return false;
            }
        }
        else if (token.isSign() && (zone.isUtc() || time.count > 0))
        {
            // `GMT+0100`, `+01:00`, `GMT-8`
            zone.sign = token.isSymbol('-') ? -1 : 1;
            auto n = 0;
            auto length = 0;
            if (scanner.peek().kind == Kind::Number)
            {
                auto number = scanner.next();
                n = number.value;
                length = number.length;
            }

            anyNumber = true;
            if (scanner.peek().isSymbol(':'))
            {
                zone.hour = n;
                zone.minute = NONE;
            }
            else if (length == 1 || length == 2)
            {
                zone.hour = n;
                zone.minute = 0;
            }
            else if (length == 3 || length == 4)
            {
                zone.hour = n / 100;
                zone.minute = n % 100;
            }
            else
            {
                return false;
            }
        }
        else if ((token.isSign() || token.isSymbol(')')) && anyNumber)
        {
            return false;
        }
    }

    return true;
}

// the seconds since 1970 of a time of this system's zone, in daylight saving time or not as the date says
long long utc_of_local(long long seconds)
{
    auto days = (seconds >= 0 ? seconds : seconds - 86399) / 86400;
    auto rest = static_cast<int>(seconds - days * 86400);
    auto z = days + 719468;
    auto era = (z >= 0 ? z : z - 146096) / 146097;
    auto dayOfEra = z - era * 146097;
    auto yearOfEra = (dayOfEra - dayOfEra / 1460 + dayOfEra / 36524 - dayOfEra / 146096) / 365;
    auto dayOfYear = dayOfEra - (365 * yearOfEra + yearOfEra / 4 - yearOfEra / 100);
    auto part = (5 * dayOfYear + 2) / 153;
    auto month = static_cast<int>(part < 10 ? part + 3 : part - 9);
    auto year = yearOfEra + era * 400 + (month <= 2 ? 1 : 0);

    std::tm tm{};
    tm.tm_year = static_cast<int>(year - 1900);
    tm.tm_mon = month - 1;
    tm.tm_mday = static_cast<int>(dayOfYear - (153 * part + 2) / 5 + 1);
    tm.tm_hour = rest / 3600;
    tm.tm_min = rest / 60 % 60;
    tm.tm_sec = rest % 60;
    tm.tm_isdst = -1;
#ifdef _WIN32
    // (mktime knows 1970 to 3000 only: another year is in the standard time of today)
    if (year >= 1970 && year <= 3000)
    {
        auto time = std::mktime(&tm);
        if (time != -1)
        {
            return time;
        }
    }

    long zone = 0;
    _get_timezone(&zone);
    return seconds + zone;
#else
    return std::mktime(&tm);
#endif
}

} // namespace

extern "C" TSLANG_EXPORT long long parse_date(const char *dateStr)
{
    if (dateStr == nullptr)
    {
        return NO_TIME;
    }

    Scanner scanner(dateStr);
    DateParts date;
    TimeParts time;
    ZoneParts zone;
    Token rest{};
    auto iso = read_iso(scanner, date, time, zone, rest);
    if (iso == Iso::Wrong || (iso == Iso::Other && !read_parts(scanner, rest, date, time, zone)))
    {
        return NO_TIME;
    }

    long long days, milliseconds;
    if (!date.read(days) || !time.read(milliseconds))
    {
        return NO_TIME;
    }

    auto seconds = days * 86400 + milliseconds / 1000;
    seconds = zone.isEmpty() ? utc_of_local(seconds) : seconds - zone.seconds();
    auto result = seconds * 1000 + milliseconds % 1000;
    return result < -8640000000000000LL || result > 8640000000000000LL ? NO_TIME : result;
}

// performance.now(): milliseconds with their fraction, on a clock that only goes forward (the system's clock is set
// now and then, and Date.now gives whole milliseconds)
extern "C" TSLANG_EXPORT double tslang_monotonic_ms()
{
    return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count();
}
