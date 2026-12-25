#include <iostream>
#include <cstdint>
#include <cstring>
#include <regex>
#include <memory>
#include <mutex>
#include <unordered_map>
#include <vector>
#include <algorithm>
#include <string>

#include "tslang_export.h"
#include "unicode_properties.h"
#include "unicode_normalization.h"
#include "regex_lookbehind.h"

// what the caller of a match knows of the text it gives (lib.ts has the same numbers)
constexpr int REGEXP_TEXT_UNKNOWN = -1;
constexpr int REGEXP_TEXT_ASCII = 0;
constexpr int REGEXP_TEXT_WIDE = 1;

void regexp_error(int code);
std::regex::flag_type get_flags(const char *flags);
std::regex_constants::match_flag_type get_match_flags(const char *flags);

// What a match gives, the handle the library's RegExp holds: std::regex's results, or those of the matcher that takes a
// lookbehind (regex_lookbehind.h), where `begin`, the start of the search, is not null
struct RegexMatch
{
    std::cmatch results;
    const char *begin = nullptr;
    std::vector<lookbehind::capture_t> captures;

    size_t size() const
    {
        return begin ? captures.size() : results.size();
    }

    // from the start of the search to the match
    size_t prefix() const
    {
        return static_cast<size_t>(begin ? captures[0].first - begin : results.prefix().length());
    }

    size_t length(size_t index) const
    {
        if (!begin)
            return static_cast<size_t>(results.length(index));
        return index < captures.size() ? static_cast<size_t>(captures[index].second - captures[index].first) : 0;
    }

    size_t position(size_t index) const
    {
        // (not results.position(): libc++ has no start to count from after a search that goes on, see get_match_flags_at)
        if (!begin)
            return static_cast<size_t>(results.prefix().length() + (results[index].first - results[0].first));
        const auto matched = index < captures.size() && captures[index].first;
        return static_cast<size_t>((matched ? captures[index].first : captures[0].second) - begin);
    }

    // whether the group took part in the match: `(a)?` of `/(a)?x/` on "x" did not
    bool matched(size_t index) const
    {
        if (!begin)
            return index < results.size() && results[index].matched;
        return index < captures.size() && captures[index].first;
    }

    std::string text(size_t index) const
    {
        if (!begin)
            return results[index].str();
        const auto matched = index < captures.size() && captures[index].first;
        return matched ? std::string(captures[index].first, captures[index].second) : std::string();
    }

    std::string format(const char *replacement) const
    {
        return begin ? lookbehind::format(captures, begin, replacement) : results.format(replacement);
    }
};

extern "C" TSLANG_EXPORT size_t regexp_match_results_size(RegexMatch *cm)
{
    return cm->size();
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_prefix_length(RegexMatch *cm)
{
    return cm->prefix();
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_suffix_position(RegexMatch *cm)
{
    return cm->prefix() + cm->length(0);
}

extern "C" TSLANG_EXPORT void regexp_match_results_sub_match_str_copy_to(RegexMatch *cm, size_t subIndex, char *buffer, size_t count)
{
    cm->text(subIndex).copy(buffer, count);
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_sub_match_str_length(RegexMatch *cm, size_t subIndex)
{
    return cm->text(subIndex).size();
}

extern "C" TSLANG_EXPORT int regexp_match_results_sub_match_matched(RegexMatch *cm, size_t subIndex)
{
    return cm->matched(subIndex) ? 1 : 0;
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_sub_match_position(RegexMatch *cm, size_t subIndex)
{
    return cm->position(subIndex);
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_sub_match_length(RegexMatch *cm, size_t subIndex)
{
    return cm->length(subIndex);
}

// a string of the caller's: new[], given back by regexp_free_string's delete[]
static char *given_string(const std::string &text)
{
    char *buffer = new char[text.size() + 1];
    std::memcpy(buffer, text.c_str(), text.size() + 1);
    return buffer;
}

extern "C" TSLANG_EXPORT char *regexp_match_results_format(RegexMatch *cm, const char *replacement)
{
    return given_string(cm->format(replacement));
}

// The named groups of a pattern, which std::regex does not know (TypeScriptCompiler#1654): `(?<year>\d+)` is `(\d+)` there,
// and `\k<year>` its number. `names` is each group's name by its number, "" of one without
static std::string without_group_names(const char *expr, std::vector<std::string> &names)
{
    const std::string source(expr);
    std::string result;
    // (first the names, all of them: `\k` may come before the group it names)
    for (auto writing : {false, true})
    {
        auto inClass = false;
        for (size_t i = 0; i < source.size(); i++)
        {
            const auto c = source[i];
            auto taken = std::string(1, c);
            if (c == '\\' && i + 1 < source.size())
            {
                taken = source.substr(i, 2);
                const auto end = !inClass && source.compare(i, 3, "\\k<") == 0 ? source.find('>', i) : std::string::npos;
                if (writing && end != std::string::npos)
                {
                    const auto found = std::find(names.begin(), names.end(), source.substr(i + 3, end - i - 3));
                    if (found != names.end())
                    {
                        // (in a group of its own, or a digit after it would be read as the number's)
                        result += "(?:\\" + std::to_string(found - names.begin() + 1) + ")";
                        i = end;
                        continue;
                    }
                }

                i++;
            }
            else if (c == '[')
            {
                inClass = true;
            }
            else if (c == ']')
            {
                inClass = false;
            }
            else if (c == '(' && !inClass)
            {
                const auto named = source.compare(i, 3, "(?<") == 0 && i + 3 < source.size() && source[i + 3] != '='
                    && source[i + 3] != '!';
                const auto end = named ? source.find('>', i) : std::string::npos;
                if (end != std::string::npos)
                {
                    if (!writing)
                        names.push_back(source.substr(i + 3, end - i - 3));
                    i = end;
                }
                else if (!writing && (i + 1 >= source.size() || source[i + 1] != '?'))
                {
                    names.push_back(std::string());
                }
            }

            if (writing)
                result += taken;
        }
    }

    return result;
}

// Unicode property escapes, `\p{Letter}`, `\P{Script=Greek}` under the u flag (TypeScriptCompiler#1899): std::regex
// knows none, and matches the UTF-8 bytes of the text. Each is the alternation of the byte sequences of its code
// points, from the tables of unicode_properties.h.
enum : int
{
    // regexp_check's codes past std::regex's own
    REGEXP_UNKNOWN_PROPERTY = 100,
};

struct property_error
{
    int code;
};

using code_point_ranges = std::vector<std::pair<uint32_t, uint32_t>>;

static code_point_ranges property_ranges(const std::string &body)
{
    // `Name`, `Name=Value`: General_Category (gc), Script (sc) or a binary property
    int kind = -1;
    std::string name = body;
    const auto equals = body.find('=');
    if (equals != std::string::npos)
    {
        const auto key = body.substr(0, equals);
        name = body.substr(equals + 1);
        if (key == "General_Category" || key == "gc")
            kind = 0;
        else if (key == "Script" || key == "sc")
            kind = 2;
        else
            throw property_error{REGEXP_UNKNOWN_PROPERTY};
    }

    for (const auto &entry : unicode_properties::names)
    {
        if ((kind < 0 ? entry.kind != 2 : entry.kind == kind) && name == entry.name)
        {
            const auto &table = unicode_properties::tables[entry.table];
            code_point_ranges result;
            for (int i = 0; i < table.count; i++)
                result.push_back({table.ranges[2 * i], table.ranges[2 * i + 1]});
            return result;
        }
    }

    throw property_error{REGEXP_UNKNOWN_PROPERTY};
}

static code_point_ranges complement(const code_point_ranges &ranges)
{
    code_point_ranges result;
    uint32_t next = 0;
    for (const auto &range : ranges)
    {
        if (range.first > next)
            result.push_back({next, range.first - 1});
        next = range.second + 1;
    }

    if (next <= 0x10FFFF)
        result.push_back({next, 0x10FFFF});
    return result;
}

static std::string byte_escape(uint32_t byte)
{
    static const char digits[] = "0123456789ABCDEF";
    return std::string("\\x") + digits[(byte >> 4) & 15] + digits[byte & 15];
}

static int utf8_encode(uint32_t cp, uint32_t bytes[4])
{
    if (cp < 0x80)
    {
        bytes[0] = cp;
        return 1;
    }

    if (cp < 0x800)
    {
        bytes[0] = 0xC0 | (cp >> 6);
        bytes[1] = 0x80 | (cp & 0x3F);
        return 2;
    }

    if (cp < 0x10000)
    {
        bytes[0] = 0xE0 | (cp >> 12);
        bytes[1] = 0x80 | ((cp >> 6) & 0x3F);
        bytes[2] = 0x80 | (cp & 0x3F);
        return 3;
    }

    bytes[0] = 0xF0 | (cp >> 18);
    bytes[1] = 0x80 | ((cp >> 12) & 0x3F);
    bytes[2] = 0x80 | ((cp >> 6) & 0x3F);
    bytes[3] = 0x80 | (cp & 0x3F);
    return 4;
}

// the byte sequences of the code points lo..hi, as `[a-b][c-d]...`, each a range of its bytes (as RE2 and Rust's
// utf8-ranges do it): the range is split until only its last bytes differ, and those over their whole span
static void utf8_sequences(uint32_t lo, uint32_t hi, std::string &ascii, std::vector<std::string> &sequences)
{
    if (lo > hi)
        return;

    // no surrogates in UTF-8
    if (lo <= 0xDFFF && hi >= 0xD800)
    {
        if (lo < 0xD800)
            utf8_sequences(lo, 0xD7FF, ascii, sequences);
        if (hi > 0xDFFF)
            utf8_sequences(0xE000, hi, ascii, sequences);
        return;
    }

    for (const uint32_t limit : {0x7Fu, 0x7FFu, 0xFFFFu})
    {
        if (lo <= limit && hi > limit)
        {
            utf8_sequences(lo, limit, ascii, sequences);
            utf8_sequences(limit + 1, hi, ascii, sequences);
            return;
        }
    }

    if (hi < 0x80)
    {
        ascii += lo == hi ? byte_escape(lo) : byte_escape(lo) + "-" + byte_escape(hi);
        return;
    }

    for (int i = 1; i < 4; i++)
    {
        const uint32_t mask = (1u << (6 * i)) - 1;
        if ((lo & ~mask) != (hi & ~mask))
        {
            if ((lo & mask) != 0)
            {
                utf8_sequences(lo, lo | mask, ascii, sequences);
                utf8_sequences((lo | mask) + 1, hi, ascii, sequences);
                return;
            }

            if ((hi & mask) != mask)
            {
                utf8_sequences(lo, (hi & ~mask) - 1, ascii, sequences);
                utf8_sequences(hi & ~mask, hi, ascii, sequences);
                return;
            }
        }
    }

    uint32_t from[4], to[4];
    const auto count = utf8_encode(lo, from);
    utf8_encode(hi, to);
    std::string sequence;
    for (int i = 0; i < count; i++)
        sequence += from[i] == to[i] ? byte_escape(from[i]) : "[" + byte_escape(from[i]) + "-" + byte_escape(to[i]) + "]";
    sequences.push_back(sequence);
}

// `extra`: a class's other members, `[...]` without the brackets, matched as one byte as before
static std::string property_alternation(const code_point_ranges &ranges, const std::string &extra)
{
    std::string ascii = extra;
    std::vector<std::string> sequences;
    for (const auto &range : ranges)
        utf8_sequences(range.first, range.second, ascii, sequences);

    std::string result = "(?:";
    auto first = true;
    if (!ascii.empty())
    {
        result += "[" + ascii + "]";
        first = false;
    }

    for (const auto &sequence : sequences)
    {
        if (!first)
            result += "|";
        result += sequence;
        first = false;
    }

    // (an empty set: nothing matches)
    if (first)
        result += "[^\\s\\S]";
    return result + ")";
}

static std::string utf8_text(uint32_t cp)
{
    uint32_t bytes[4];
    const auto count = utf8_encode(cp, bytes);
    std::string text;
    for (auto index = 0; index < count; index++)
        text += static_cast<char>(bytes[index]);
    return text;
}

// `count` hexadecimal digits at `at`, or -1
static int64_t hex_at(const std::string &source, size_t at, size_t count)
{
    if (count == 0 || count > 8 || at + count > source.size())
        return -1;
    int64_t value = 0;
    for (size_t index = at; index < at + count; index++)
    {
        const auto c = source[index];
        const auto digit = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
        if (digit < 0)
            return -1;
        value = value * 16 + digit;
    }

    return value;
}

static bool has_unicode_flag(const char *flags)
{
    return std::strchr(flags, 'u') || std::strchr(flags, 'v');
}

// `\u0300`, `\ud83d\ude00`, `\xE9` and, with the u flag, `\u{1F600}`: the character's UTF-8 text, which is what is matched
// (TypeScriptCompiler#2249: std::regex over bytes refuses one past `\xFF`, and matched `\xE9` as a byte)
static std::string with_code_point_escapes(const std::string &source, const char *flags)
{
    if (source.find("\\u") == std::string::npos && source.find("\\x") == std::string::npos)
        return source;

    std::string result;
    for (size_t i = 0; i < source.size(); i++)
    {
        if (source[i] != '\\' || i + 1 >= source.size())
        {
            result += source[i];
            continue;
        }

        const auto kind = source[i + 1];
        int64_t cp = -1;
        size_t length = 0;
        if (kind == 'x')
        {
            cp = hex_at(source, i + 2, 2);
            length = 4;
        }
        else if (kind == 'u' && i + 2 < source.size() && source[i + 2] == '{' && has_unicode_flag(flags))
        {
            const auto end = source.find('}', i);
            if (end != std::string::npos)
            {
                cp = hex_at(source, i + 3, end - i - 3);
                length = end - i + 1;
            }

            if (cp < 0 || cp > 0x10FFFF)
                throw std::regex_error(std::regex_constants::error_escape);
        }
        else if (kind == 'u')
        {
            cp = hex_at(source, i + 2, 4);
            length = 6;
            if (cp >= 0xD800 && cp <= 0xDBFF && i + 7 < source.size() && source[i + 6] == '\\' && source[i + 7] == 'u')
            {
                const auto low = hex_at(source, i + 8, 4);
                if (low >= 0xDC00 && low <= 0xDFFF)
                {
                    cp = 0x10000 + ((cp - 0xD800) << 10) + (low - 0xDC00);
                    length = 12;
                }
            }
        }

        if (cp < 0)
        {
            result += source.substr(i, 2);
            i++;
            continue;
        }

        // (one of ASCII stays an escape: it may be `[` or `*`)
        result += cp < 0x80 ? byte_escape(static_cast<uint32_t>(cp)) : utf8_text(static_cast<uint32_t>(cp));
        i += length - 1;
    }

    return result;
}

// the character at `at`, which moves past it; a byte that starts none is itself
static uint32_t code_point_at(const std::string &source, size_t &at)
{
    const auto byte = [&](size_t index) { return static_cast<uint32_t>(static_cast<unsigned char>(source[index])); };
    const auto first = byte(at++);
    const auto more = first >= 0xF0 ? 3 : first >= 0xE0 ? 2 : first >= 0xC0 ? 1 : 0;
    if (more == 0 || at + more > source.size())
        return first;
    auto cp = first & (0x3F >> more);
    for (auto index = 0; index < more; index++)
    {
        const auto next = byte(at + index);
        if ((next & 0xC0) != 0x80)
            return first;
        cp = (cp << 6) | (next & 0x3F);
    }

    at += more;
    return cp;
}

static code_point_ranges merged_ranges(code_point_ranges ranges)
{
    std::sort(ranges.begin(), ranges.end());
    code_point_ranges merged;
    for (const auto &range : ranges)
    {
        if (!merged.empty() && range.first <= merged.back().second + 1)
            merged.back().second = std::max(merged.back().second, range.second);
        else
            merged.push_back(range);
    }

    return merged;
}

// `\d`, `\w`, `\s` and their opposites; none for any other letter
static code_point_ranges class_escape_ranges(char kind)
{
    code_point_ranges ranges;
    switch (kind)
    {
    case 'd':
    case 'D':
        ranges = {{'0', '9'}};
        break;
    case 'w':
    case 'W':
        ranges = {{'0', '9'}, {'A', 'Z'}, {'_', '_'}, {'a', 'z'}};
        break;
    case 's':
    case 'S':
        ranges = {{0x09, 0x0D}, {0x20, 0x20}, {0xA0, 0xA0}, {0x1680, 0x1680}, {0x2000, 0x200A}, {0x2028, 0x2029},
                  {0x202F, 0x202F}, {0x205F, 0x205F}, {0x3000, 0x3000}, {0xFEFF, 0xFEFF}};
        break;
    default:
        return ranges;
    }

    return kind == 'D' || kind == 'W' || kind == 'S' ? complement(ranges) : ranges;
}

// the code points of a class's members, what is between its brackets
static code_point_ranges class_ranges(const std::string &members, const char *flags)
{
    const auto unicode = has_unicode_flag(flags);
    code_point_ranges ranges;
    // one member: a character, or a set of them (`\w`, `\p{L}`), which starts no range
    const auto member = [&](size_t &at, uint32_t &cp) {
        if (members[at] != '\\' || at + 1 >= members.size())
        {
            cp = code_point_at(members, at);
            return true;
        }

        const auto kind = members[at + 1];
        if (unicode && (kind == 'p' || kind == 'P') && at + 2 < members.size() && members[at + 2] == '{')
        {
            const auto end = members.find('}', at);
            if (end == std::string::npos)
                throw property_error{REGEXP_UNKNOWN_PROPERTY};
            auto property = property_ranges(members.substr(at + 3, end - at - 3));
            if (kind == 'P')
                property = complement(property);
            ranges.insert(ranges.end(), property.begin(), property.end());
            at = end + 1;
            return false;
        }

        const auto set = class_escape_ranges(kind);
        if (!set.empty())
        {
            ranges.insert(ranges.end(), set.begin(), set.end());
            at += 2;
            return false;
        }

        const auto hex = kind == 'x' ? hex_at(members, at + 2, 2) : -1;
        if (hex >= 0)
        {
            cp = static_cast<uint32_t>(hex);
            at += 4;
            return true;
        }

        if (kind == 'c' && at + 2 < members.size())
        {
            cp = static_cast<unsigned char>(members[at + 2]) & 31;
            at += 3;
            return true;
        }

        at++;
        cp = code_point_at(members, at);
        cp = kind == 'n' ? '\n' : kind == 'r' ? '\r' : kind == 't' ? '\t' : kind == 'v' ? '\v' : kind == 'f' ? '\f'
             : kind == 'b' ? '\b' : kind == '0' ? 0 : cp;
        return true;
    };

    for (size_t at = 0; at < members.size();)
    {
        uint32_t lo = 0;
        if (!member(at, lo))
            continue;
        auto hi = lo;
        if (at + 1 < members.size() && members[at] == '-')
        {
            auto next = at + 1;
            if (member(next, hi))
            {
                if (hi < lo)
                    throw std::regex_error(std::regex_constants::error_range);
                at = next;
            }
            else
            {
                // (`[a-\d]`: the three of them)
                ranges.push_back({'-', '-'});
                hi = lo;
                at = next;
            }
        }

        ranges.push_back({lo, hi});
    }

    if (std::strchr(flags, 'i'))
    {
        // (ASCII's letters in both cases: a class of [^...] can't leave it to the engine)
        const auto given = ranges;
        for (const auto &range : given)
        {
            for (auto letter = std::max<uint32_t>(range.first, 'A'); letter <= std::min<uint32_t>(range.second, 'z'); letter++)
            {
                if (letter <= 'Z' || letter >= 'a')
                    ranges.push_back({letter ^ 0x20, letter ^ 0x20});
            }
        }
    }

    return merged_ranges(ranges);
}

static bool has_non_ascii(const std::string &text)
{
    return std::any_of(text.begin(), text.end(), [](char c) { return static_cast<unsigned char>(c) >= 0x80; });
}

// ...of the text a match searches, in place and eight bytes at a time: it is asked at every exec and test of a pattern
// that a character past ASCII matters to, and a copy of the text made each call grew a loop of matches with the square
// of the text (TypeScriptCompilerDefaultLib#199)
static bool has_non_ascii(const char *text, const char *end)
{
    while (end - text >= 8)
    {
        uint64_t word;
        std::memcpy(&word, text, 8);
        if (word & 0x8080808080808080ULL)
            return true;
        text += 8;
    }

    for (; text < end; text++)
    {
        if (static_cast<unsigned char>(*text) >= 0x80)
            return true;
    }

    return false;
}

// What of a pattern is not a match of single bytes, in place: `\p{...}` and `\P{...}` with the u (or v) flag, and a class
// with one of them or a character past ASCII in it (`[é]`, `[\u0300-\u036f]`, `[^\u0000-\u007f]`, #2249), are the
// alternation of the byte sequences of their code points; a character past ASCII that is repeated (`é+`) is a group.
// `alternations` says that one was made. `wide`: the text searched has characters past ASCII, so a `.`, a `[^...]`, `\D`, `\W`
// and `\S` take a whole one, not its first byte (TypeScriptCompiler#2265)
static std::string with_code_points(const std::string &source, const char *flags, bool wide, bool &alternations)
{
    static const std::string wide_character = "[\\xC0-\\xFF][\\x80-\\xBF]+";
    // `bytes` takes a byte of what the pattern has before `next`, `ascii` one of ASCII only. Repeated with `*`, or with a greedy
    // `+`, single bytes take the same text, and std::regex loops over them without recursion
    const auto add_wide = [&](std::string &result, const std::string &bytes, const std::string &ascii, size_t next) {
        const auto repeat = next < source.size() ? source[next] : '\0';
        const auto lazy = next + 1 < source.size() && source[next + 1] == '?';
        if (!wide || repeat == '*' || (repeat == '+' && !lazy))
        {
            result += bytes;
            return;
        }

        result += "(?:" + ascii + "|" + wide_character + ")";
        alternations = true;
    };
    const auto unicode = has_unicode_flag(flags);
    std::string result;
    for (size_t i = 0; i < source.size(); i++)
    {
        const auto c = source[i];
        if (c == '\\' && i + 1 < source.size())
        {
            if ((source[i + 1] == 'p' || source[i + 1] == 'P') && i + 2 < source.size() && source[i + 2] == '{')
            {
                const auto end = source.find('}', i);
                if (!unicode)
                {
                    // without the flag `\p{L}` is `p{L}` (JavaScript's Annex B), which std::regex reads as `p` repeated
                    result += source[i + 1];
                    result += "\\{";
                    if (end == std::string::npos)
                    {
                        i += 2;
                        continue;
                    }

                    result += source.substr(i + 3, end - i - 3) + "\\}";
                    i = end;
                    continue;
                }

                if (end == std::string::npos)
                    throw property_error{REGEXP_UNKNOWN_PROPERTY};
                auto ranges = property_ranges(source.substr(i + 3, end - i - 3));
                if (source[i + 1] == 'P')
                    ranges = complement(ranges);
                result += property_alternation(ranges, "");
                alternations = true;
                i = end;
                continue;
            }

            const auto kind = source[i + 1];
            if (kind == 'D' || kind == 'W' || kind == 'S')
            {
                const auto opposite = kind == 'D' ? "d" : kind == 'W' ? "w" : "s";
                add_wide(result, source.substr(i, 2), std::string("[^\\x80-\\xFF\\") + opposite + "]", i + 2);
            }
            else
            {
                result += source.substr(i, 2);
            }

            i++;
            continue;
        }

        if (c == '.')
        {
            const auto dotAll = std::strchr(flags, 's') != nullptr;
            add_wide(result, ".", dotAll ? "[\\x00-\\x7F]" : "[^\\x80-\\xFF\\n\\r]", i + 1);
            continue;
        }

        if (c == '[')
        {
            // the class, to its `]`
            size_t j = i + 1;
            const auto negated = j < source.size() && source[j] == '^';
            if (negated)
                j++;
            const auto start = j;
            auto hasProperty = false;
            for (; j < source.size() && source[j] != ']'; j++)
            {
                if (source[j] == '\\' && j + 1 < source.size())
                {
                    j++;
                    hasProperty |= unicode && (source[j] == 'p' || source[j] == 'P') && j + 1 < source.size() && source[j + 1] == '{';
                }
            }

            const auto members = source.substr(start, j - start);
            if (j >= source.size() || (!hasProperty && !has_non_ascii(members)))
            {
                const auto bytes = source.substr(i, j - i + 1);
                if (negated && j < source.size() && !members.empty())
                    add_wide(result, bytes, "[^\\x80-\\xFF" + std::string(members[0] == '-' ? "\\" : "") + members + "]", j + 1);
                else
                    result += bytes;
                i = j;
                continue;
            }

            auto ranges = class_ranges(members, flags);
            if (negated)
                ranges = complement(ranges);
            result += property_alternation(ranges, "");
            alternations = true;
            i = j;
            continue;
        }

        if (static_cast<unsigned char>(c) >= 0xC0)
        {
            auto end = i;
            code_point_at(source, end);
            const auto character = source.substr(i, end - i);
            const auto repeated = end < source.size() && std::strchr("*+?{", source[end]) && character.size() > 1;
            result += repeated ? "(?:" + character + ")" : character;
            i = end - 1;
            continue;
        }

        result += c;
    }

    return result;
}

// of a pattern with the s flag: a `.` takes a line break too, which std::regex has no flag for (TypeScriptCompiler#2187)
static std::string with_dots_for_all(const std::string &source)
{
    std::string result;
    auto inClass = false;
    for (size_t i = 0; i < source.size(); i++)
    {
        const auto c = source[i];
        if (c == '\\' && i + 1 < source.size())
        {
            result += c;
            result += source[++i];
            continue;
        }

        if (c == '[')
            inClass = true;
        else if (c == ']')
            inClass = false;

        if (c == '.' && !inClass)
            result += "[\\s\\S]";
        else
            result += c;
    }

    return result;
}

// A pattern with \p{...} or \P{...} is compiled once and kept for the program's life (TypeScriptCompiler#1986): its
// classes are alternations of hundreds of UTF-8 sequences, and libc++ frees a pattern's states recursively, a frame a
// state - that overflowed the 1 MB stack of an Emscripten debug link each time one was freed. Never freed, never
// destroyed at exit either (the map is not a static object). Matching with a const regex from several threads is safe.
static std::shared_ptr<const std::regex> kept_regex(const std::string &source, std::regex::flag_type flags)
{
    static auto *guard = new std::mutex();
    static auto *kept = new std::unordered_map<std::string, const std::regex *>();
    auto key = source + '\0' + std::to_string(static_cast<int>(flags));
    std::lock_guard<std::mutex> lock(*guard);
    auto found = kept->find(key);
    if (found == kept->end())
    {
        // (a pattern std::regex refuses throws here, and is not kept)
        found = kept->emplace(key, new std::regex(source, flags)).first;
    }

    return std::shared_ptr<const std::regex>(found->second, [](const std::regex *) {});
}

// the compiled pattern. A property std::regex can't take throws property_error
// `wideMatters`: the pattern for a text with characters past ASCII is another one (it has a `.`, a `[^...]`, `\D`, `\W` or
// `\S`); of a pattern where it is the same, the text need not be looked at
static std::shared_ptr<const std::regex> compile_new_regex(const char *expr, const char *flags, bool wide, bool &wideMatters)
{
    std::vector<std::string> names;
    std::string withoutNames = without_group_names(expr, names);
    auto isKept = false;
    const auto escaped = with_code_point_escapes(withoutNames, flags);
    auto source = with_code_points(escaped, flags, wide, isKept);
    auto isKeptOther = false;
    wideMatters = with_code_points(escaped, flags, !wide, isKeptOther) != source;
    if (std::strchr(flags, 's'))
        source = with_dots_for_all(source);
    if (isKept)
    {
        return kept_regex(source, get_flags(flags));
    }

    return std::make_shared<const std::regex>(source, get_flags(flags));
}

// ...or the one made for an earlier call: compiling takes several times longer than a short match, and a RegExp has only
// its source and flags to give here. The last patterns used are kept, a program making new ones without end keeps no more
// than these. Never destroyed at exit (the list is not a static object), as in kept_regex.
// `wideMatters`, when asked for: see compile_new_regex
static std::shared_ptr<const std::regex> compile_regex(const char *expr, const char *flags, bool wide = false, bool *wideMatters = nullptr)
{
    struct Compiled
    {
        std::string expr;
        std::string flags;
        bool wide;
        bool wideMatters;
        std::shared_ptr<const std::regex> pattern;
    };
    constexpr size_t most = 32;
    static auto *guard = new std::mutex();
    static auto *compiled = new std::vector<Compiled>();
    // (a pattern no longer kept is freed after the lock is released)
    std::shared_ptr<const std::regex> dropped;
    {
        std::lock_guard<std::mutex> lock(*guard);
        for (size_t index = 0; index < compiled->size(); index++)
        {
            const auto &entry = (*compiled)[index];
            if (entry.wide == wide && entry.expr == expr && entry.flags == flags)
            {
                // to the front: the last one is the one not used for the longest time
                std::rotate(compiled->begin(), compiled->begin() + index, compiled->begin() + index + 1);
                if (wideMatters)
                    *wideMatters = compiled->front().wideMatters;
                return compiled->front().pattern;
            }
        }
    }

    auto matters = false;
    auto pattern = compile_new_regex(expr, flags, wide, matters);
    if (wideMatters)
        *wideMatters = matters;
    std::lock_guard<std::mutex> lock(*guard);
    if (compiled->size() >= most)
    {
        dropped = std::move(compiled->back().pattern);
        compiled->pop_back();
    }

    compiled->insert(compiled->begin(), {expr, flags, wide, matters, pattern});
    return pattern;
}

// a pattern with a lookbehind, which std::regex does not take (TypeScriptCompiler#2170)
struct LookbehindPattern
{
    lookbehind::NodePtr root;
    int groups = 0;
};

// null of a pattern without one
static std::unique_ptr<LookbehindPattern> compile_lookbehind(const char *expr, const char *flags)
{
    if (!std::strstr(expr, "(?<=") && !std::strstr(expr, "(?<!"))
        return nullptr;
    std::vector<std::string> names;
    const std::string source = without_group_names(expr, names);
    if (!lookbehind::is_needed(source))
        return nullptr;
    const lookbehind::property_t property = [](const std::string &name) {
        lookbehind::ranges_t ranges;
        for (const auto &range : property_ranges(name))
            ranges.push_back({static_cast<uint32_t>(range.first), static_cast<uint32_t>(range.second)});
        return ranges;
    };
    lookbehind::Parser parser(source, flags, property);
    auto pattern = std::make_unique<LookbehindPattern>();
    pattern->root = parser.parse();
    pattern->groups = parser.groups;
    return pattern;
}

// The patterns a thread matched with last, ready for its next match (#212). A RegExp has only its source and flags to give
// at each call, and each call found the pattern by them twice: a lookbehind pattern was parsed anew, and compile_regex
// took its lock, looked through its list and counted the pattern's use up and down - 36 ns of a `test` that takes 20.
// Here they are compared with those of the thread's last four patterns, and nothing is locked or counted. A pattern a
// thread holds here lives as long as the thread does, also once compile_regex's list has let go of it.
struct ReadyPattern
{
    std::string expr;
    std::string flags;
    bool used = false;
    // with a lookbehind: the matcher's (regex_lookbehind.h); else std::regex's, and the one for a text with characters
    // past ASCII where that is another (`wideMatters`, see compile_new_regex), made when such a text is first searched
    std::shared_ptr<const LookbehindPattern> behind;
    std::shared_ptr<const std::regex> narrow;
    std::shared_ptr<const std::regex> wide;
    bool wideMatters = false;
};

// a property error as std::regex's
static ReadyPattern &ready_pattern(const char *expr, const char *flags)
{
    constexpr size_t most = 4;
    thread_local ReadyPattern ready[most];
    thread_local size_t oldest = 0;
    for (auto &entry : ready)
    {
        if (entry.used && entry.expr == expr && entry.flags == flags)
            return entry;
    }

    ReadyPattern made;
    made.expr = expr;
    made.flags = flags;
    made.used = true;
    try
    {
        made.behind = compile_lookbehind(expr, flags);
        if (!made.behind)
            made.narrow = compile_regex(expr, flags, false, &made.wideMatters);
    }
    catch (property_error &)
    {
        throw std::regex_error(std::regex_constants::error_ctype);
    }

    auto &slot = ready[oldest];
    oldest = (oldest + 1) % most;
    slot = std::move(made);
    return slot;
}

// ...its std::regex for a match. The text searched is [text, end). `kind` is what the caller knows of it:
// REGEXP_TEXT_ASCII, REGEXP_TEXT_WIDE (it has characters past ASCII), or REGEXP_TEXT_UNKNOWN, and then it is looked at
// here - only for a pattern that is another one for such a text, which most are not
static const std::regex &ready_regex(ReadyPattern &ready, const char *text, const char *end, int kind = REGEXP_TEXT_UNKNOWN)
{
    if (!ready.wideMatters)
        return *ready.narrow;
    const auto wide = kind == REGEXP_TEXT_UNKNOWN ? has_non_ascii(text, end) : kind == REGEXP_TEXT_WIDE;
    if (!wide)
        return *ready.narrow;
    if (!ready.wide)
    {
        try
        {
            ready.wide = compile_regex(ready.expr.c_str(), ready.flags.c_str(), true);
        }
        catch (property_error &)
        {
            throw std::regex_error(std::regex_constants::error_ctype);
        }
    }

    return *ready.wide;
}

// 0 of a pattern std::regex takes, else why not: 1-12 the engine's error (in the order of
// std::regex_constants::error_type), or REGEXP_UNKNOWN_PROPERTY (RegExp's constructor throws a SyntaxError with it)
extern "C" TSLANG_EXPORT int regexp_check(const char *expr, const char *flags)
{
    try
    {
        // (made as a match makes it: one with property escapes is kept, not freed here)
        if (!compile_lookbehind(expr, flags))
            compile_regex(expr, flags);
        return 0;
    }
    catch (property_error &e)
    {
        return e.code;
    }
    catch (std::regex_error &e)
    {
        // (std::regex_constants::error_type's values differ between the C++ libraries)
        // (an if per value: a switch names every value, which differ, or is warned about, C4061)
        static const std::regex_constants::error_type codes[] = {
            std::regex_constants::error_collate, std::regex_constants::error_ctype,    std::regex_constants::error_escape,
            std::regex_constants::error_backref, std::regex_constants::error_brack,    std::regex_constants::error_paren,
            std::regex_constants::error_brace,   std::regex_constants::error_badbrace, std::regex_constants::error_range,
            std::regex_constants::error_space,   std::regex_constants::error_badrepeat};
        for (size_t index = 0; index < sizeof(codes) / sizeof(codes[0]); index++)
        {
            if (e.code() == codes[index])
            {
                return static_cast<int>(index) + 1;
            }
        }

        return 12;
    }
    catch (...)
    {
        return 12;
    }
}

// what the text before `position` adds to the flags: there is a character before the start of the search, which `^` and
// `\b` look at (TypeScriptCompiler#1643)
static std::regex_constants::match_flag_type get_match_flags_at(const char *flags, size_t position)
{
    auto matchFlags = get_match_flags(flags);
    if (position > 0)
    {
        matchFlags |= std::regex_constants::match_prev_avail;
#ifdef _LIBCPP_VERSION
        // libc++'s `^` matches at the start of a search in spite of match_prev_avail, which also takes match_not_bol
        // away. Its regex_iterator goes on with this flag, and then `^` looks at the character before
        matchFlags |= std::regex_constants::__no_update_pos;
#endif
    }

    return matchFlags;
}

// the search starts at `position` of `s`; the result is counted from there. `length` is the text's, which the string
// keeps: the end of the text is not looked for at each call. `kind`: see ready_regex
extern "C" TSLANG_EXPORT int regexp_test(const char *expr, const char *flags, const char *s, size_t position, size_t length, int kind)
{
    try
    {
        if (position > length)
            return -1;

        auto &ready = ready_pattern(expr, flags);
        if (auto *behind = ready.behind.get())
        {
            lookbehind::Matcher matcher(s, flags, behind->groups);
            return matcher.search(*behind->root, position) ? static_cast<int>(matcher.captures[0].second - (s + position)) : -1;
        }

        // (the thread's: the room for a match's groups is asked for once, not at each call that finds one)
        thread_local std::cmatch cm;
        // (the text from `position` on is what tells: a pattern for ASCII finds in an ASCII text what the other one does)
        const auto &pattern = ready_regex(ready, s + position, s + length, kind);
        if (std::regex_search(s + position, s + length, cm, pattern, get_match_flags_at(flags, position)))
        {
            return static_cast<int>(cm.prefix().length() + cm.length(0));
        }

        return -1;
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return -1;
}

// `length` and `kind` as regexp_test's
extern "C" TSLANG_EXPORT RegexMatch *regexp_exec(const char *expr, const char *flags, const char *s, size_t position, RegexMatch *cm,
                                                 size_t length, int kind)
{
    // the results it makes here are the caller's only when it returns them: with no match, or a
    // pattern that is not one, they are given back, where they used to be lost
    RegexMatch *made = nullptr;
    try
    {
        if (cm == nullptr)
        {
            made = new RegexMatch();
            cm = made;
        }

        auto &ready = ready_pattern(expr, flags);
        if (auto *behind = ready.behind.get())
        {
            lookbehind::Matcher matcher(s, flags, behind->groups);
            if (matcher.search(*behind->root, position))
            {
                cm->begin = s + position;
                cm->captures = std::move(matcher.captures);
                return cm;
            }

            delete made;
            return nullptr;
        }

        cm->begin = nullptr;
        if (position > length)
        {
            delete made;
            return nullptr;
        }

        const auto &pattern = ready_regex(ready, s + position, s + length, kind);
        if (std::regex_search(s + position, s + length, cm->results, pattern, get_match_flags_at(flags, position)))
        {
            return cm;
        }
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    delete made;
    return nullptr;
}

extern "C" TSLANG_EXPORT char* regexp_replace(const char *expr, const char *flags, const char *s, const char* replacement)
{
    try
    {
        auto &ready = ready_pattern(expr, flags);
        if (auto *behind = ready.behind.get())
        {
            const auto everyMatch = std::strchr(flags, 'g') != nullptr;
            const auto length = std::strlen(s);
            lookbehind::Matcher matcher(s, flags, behind->groups);
            std::string result;
            size_t copied = 0;
            size_t position = 0;
            while (position <= length && matcher.search(*behind->root, position))
            {
                const auto start = static_cast<size_t>(matcher.captures[0].first - s);
                const auto end = static_cast<size_t>(matcher.captures[0].second - s);
                result.append(s + copied, start - copied);
                result += lookbehind::format(matcher.captures, s, replacement);
                copied = end;
                position = end;
                if (!everyMatch)
                    break;
                if (end == start)
                {
                    // (an empty match: on by a whole character)
                    if (end >= length)
                        break;
                    auto next = s + end;
                    lookbehind::read_forward(next, s + length);
                    position = static_cast<size_t>(next - s);
                }
            }

            result.append(s + copied, length - copied);
            return given_string(result);
        }

        std::string text(s);
        const auto &pattern = ready_regex(ready, text.data(), text.data() + text.size());
        return given_string(std::regex_replace(text, pattern, replacement, get_match_flags(flags)));
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return nullptr;
}

extern "C" TSLANG_EXPORT void regexp_free(RegexMatch *cm)
{
    if (cm != nullptr)
    {
        delete cm;
        cm = nullptr;
    }
}

extern "C" TSLANG_EXPORT void regexp_free_string(char *c)
{
    delete[] c;
}

std::regex::flag_type get_flags(const char *flags) 
{
    auto result = std::regex::ECMAScript;
    auto str = std::string(flags);
    for (auto c : str) 
    {
        switch (c)
        {
            case 'i': 
                result |= std::regex::icase;
                break;
            case 'm':
                result |= std::regex::multiline;
                break;
        }
    }

    return result;
}

std::regex_constants::match_flag_type get_match_flags(const char *flags)
{
    // (no flag changes them: `m` is the pattern's, see get_flags)
    (void)flags;
    return std::regex_constants::match_default;
}

void regexp_error(int code)
{
    switch (code) {
        case std::regex_constants::error_collate: 
            std::cerr << "The expression contained an invalid collating element name.\n";
            break;
        case std::regex_constants::error_ctype: 
            std::cerr << "The expression contained an invalid character class name.\n";
            break;
        case std::regex_constants::error_escape: 
            std::cerr << "The expression contained an invalid escaped character, or a trailing escape.\n";
            break;
        case std::regex_constants::error_backref: 
            std::cerr << "The expression contained an invalid back reference.\n";
            break;
        case std::regex_constants::error_brack: 
            std::cerr << "The expression contained mismatched brackets ([ and ]).\n";
            break;
        case std::regex_constants::error_paren: 
            std::cerr << "The expression contained mismatched parentheses (( and )).\n";
            break;
        case std::regex_constants::error_brace: 
            std::cerr << "The expression contained mismatched braces ({ and }).\n";
            break;
        case std::regex_constants::error_badbrace: 
            std::cerr << "The expression contained an invalid range between braces ({ and }).\n";
            break;
        case std::regex_constants::error_range: 
            std::cerr << "The expression contained an invalid character range.\n";
            break;
        case std::regex_constants::error_space: 
            std::cerr << "There was insufficient memory to convert the expression into a finite state machine.\n";
            break;
        case std::regex_constants::error_badrepeat: 
            std::cerr << "The expression contained a repeat specifier (one of *?+{) that was not preceded by a valid regular expression.\n";
            break;
        case std::regex_constants::error_complexity: 
            std::cerr << "The complexity of an attempted match against a regular expression exceeded a pre-set level.\n";
            break;
        case std::regex_constants::error_stack: 
            std::cerr << "There was insufficient memory to determine whether the regular expression could match the specified character sequence.\n";
            break;
#ifdef WIN32            
        case std::regex_constants::error_parse: 
            std::cerr << "There was parsing error.\n";
            break;
        case std::regex_constants::error_syntax: 
            std::cerr << "There was syntax error.\n";
            break;
#endif            
        default:
            std::cerr << "Some other regex exception happened.\n";
            break;
    }
}


// String.prototype.normalize (TypeScriptCompiler#1979): `form` 0 NFC, 1 NFD, 2 NFKC, 3 NFKD. The text is decomposed
// (canonically, or by compatibility too), its combining marks put in canonical order, and for NFC and NFKC composed again.
// Hangul syllables are decomposed and composed by formula. A new text, given back with regexp_free_string; text that is
// not UTF-8 is read a byte as a code point.
namespace
{
    const uint32_t HANGUL_S = 0xAC00, HANGUL_L = 0x1100, HANGUL_V = 0x1161, HANGUL_T = 0x11A7;
    const uint32_t HANGUL_L_COUNT = 19, HANGUL_V_COUNT = 21, HANGUL_T_COUNT = 28;
    const uint32_t HANGUL_N_COUNT = HANGUL_V_COUNT * HANGUL_T_COUNT, HANGUL_S_COUNT = HANGUL_L_COUNT * HANGUL_N_COUNT;

    uint8_t combining_class(uint32_t cp)
    {
        auto end = std::end(combining_classes);
        auto it = std::lower_bound(std::begin(combining_classes), end, cp,
                                   [](const combining_entry &entry, uint32_t value) { return entry.cp < value; });
        return it != end && it->cp == cp ? it->ccc : static_cast<uint8_t>(0);
    }

    void decompose(uint32_t cp, bool compatibility, std::vector<uint32_t> &out)
    {
        if (cp >= HANGUL_S && cp < HANGUL_S + HANGUL_S_COUNT)
        {
            auto index = cp - HANGUL_S;
            out.push_back(HANGUL_L + index / HANGUL_N_COUNT);
            out.push_back(HANGUL_V + (index % HANGUL_N_COUNT) / HANGUL_T_COUNT);
            if (index % HANGUL_T_COUNT != 0)
            {
                out.push_back(HANGUL_T + index % HANGUL_T_COUNT);
            }

            return;
        }

        auto end = std::end(decompositions);
        auto it = std::lower_bound(std::begin(decompositions), end, cp,
                                   [](const decomposition_entry &entry, uint32_t value) { return entry.cp < value; });
        if (it == end || it->cp != cp)
        {
            out.push_back(cp);
            return;
        }

        auto offset = compatibility ? it->nfkd_offset : it->nfd_offset;
        auto length = compatibility ? it->nfkd_length : it->nfd_length;
        out.insert(out.end(), normalization_data + offset, normalization_data + offset + length);
    }

    // the canonical composite of two, or 0
    uint32_t composite_of(uint32_t first, uint32_t second)
    {
        if (first >= HANGUL_L && first < HANGUL_L + HANGUL_L_COUNT && second >= HANGUL_V && second < HANGUL_V + HANGUL_V_COUNT)
        {
            return HANGUL_S + ((first - HANGUL_L) * HANGUL_V_COUNT + (second - HANGUL_V)) * HANGUL_T_COUNT;
        }

        if (first >= HANGUL_S && first < HANGUL_S + HANGUL_S_COUNT && (first - HANGUL_S) % HANGUL_T_COUNT == 0
            && second > HANGUL_T && second < HANGUL_T + HANGUL_T_COUNT)
        {
            return first + (second - HANGUL_T);
        }

        auto end = std::end(compositions);
        auto it = std::lower_bound(std::begin(compositions), end, std::make_pair(first, second),
                                   [](const composition_entry &entry, std::pair<uint32_t, uint32_t> value) {
                                       return entry.first < value.first || (entry.first == value.first && entry.second < value.second);
                                   });
        return it != end && it->first == first && it->second == second ? it->composite : 0;
    }

    void decode_utf8(const char *text, std::vector<uint32_t> &out)
    {
        auto bytes = reinterpret_cast<const unsigned char *>(text);
        size_t i = 0;
        while (bytes[i] != 0)
        {
            auto b0 = bytes[i];
            auto continuation = [&](size_t k) { return bytes[i + k] != 0 && (bytes[i + k] & 0xC0) == 0x80; };
            if (b0 >= 0xF0 && continuation(1) && continuation(2) && continuation(3))
            {
                out.push_back(((b0 & 0x07u) << 18) | ((bytes[i + 1] & 0x3Fu) << 12) | ((bytes[i + 2] & 0x3Fu) << 6) | (bytes[i + 3] & 0x3Fu));
                i += 4;
            }
            else if (b0 >= 0xE0 && continuation(1) && continuation(2))
            {
                out.push_back(((b0 & 0x0Fu) << 12) | ((bytes[i + 1] & 0x3Fu) << 6) | (bytes[i + 2] & 0x3Fu));
                i += 3;
            }
            else if (b0 >= 0xC0 && continuation(1))
            {
                out.push_back(((b0 & 0x1Fu) << 6) | (bytes[i + 1] & 0x3Fu));
                i += 2;
            }
            else
            {
                out.push_back(b0);
                i += 1;
            }
        }
    }

    void encode_utf8(uint32_t cp, std::string &out)
    {
        if (cp < 0x80)
        {
            out.push_back(static_cast<char>(cp));
        }
        else if (cp < 0x800)
        {
            out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
        else if (cp < 0x10000)
        {
            out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
        else
        {
            out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
            out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
        }
    }
}

extern "C" TSLANG_EXPORT char *string_normalize(const char *text, int form)
{
    std::vector<uint32_t> codePoints;
    decode_utf8(text, codePoints);

    std::vector<uint32_t> decomposed;
    decomposed.reserve(codePoints.size());
    for (auto cp : codePoints)
    {
        decompose(cp, form >= 2, decomposed);
    }

    // canonical order: each run of combining marks sorted by its class, stable
    size_t start = 0;
    while (start < decomposed.size())
    {
        if (combining_class(decomposed[start]) == 0)
        {
            start++;
            continue;
        }

        auto end = start;
        while (end < decomposed.size() && combining_class(decomposed[end]) != 0)
        {
            end++;
        }

        std::stable_sort(decomposed.begin() + static_cast<std::ptrdiff_t>(start), decomposed.begin() + static_cast<std::ptrdiff_t>(end),
                         [](uint32_t left, uint32_t right) { return combining_class(left) < combining_class(right); });
        start = end;
    }

    std::vector<uint32_t> result;
    if (form == 0 || form == 2)
    {
        // composition: a character joins the last starter when it is next to it, or when the last character kept since
        // has a lower class than its own, not 0 (anything else blocks it)
        result.reserve(decomposed.size());
        size_t starter = SIZE_MAX;
        uint8_t lastClass = 0;
        for (auto cp : decomposed)
        {
            auto cls = combining_class(cp);
            if (starter != SIZE_MAX)
            {
                auto adjacent = result.size() == starter + 1;
                if (adjacent || (lastClass != 0 && lastClass < cls))
                {
                    auto composite = composite_of(result[starter], cp);
                    if (composite != 0)
                    {
                        result[starter] = composite;
                        continue;
                    }
                }
            }

            if (cls == 0)
            {
                starter = result.size();
            }

            lastClass = cls;
            result.push_back(cp);
        }
    }
    else
    {
        result = std::move(decomposed);
    }

    std::string utf8;
    utf8.reserve(result.size());
    for (auto cp : result)
    {
        encode_utf8(cp, utf8);
    }

    auto len = utf8.size();
    char *buffer = new char[len + 1];
    std::memcpy(buffer, utf8.c_str(), len);
    buffer[len] = 0;
    return buffer;
}
