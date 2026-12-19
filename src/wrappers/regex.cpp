#include <iostream>
#include <cstring>
#include <regex>
#include <vector>
#include <algorithm>
#include <string>

#include "tslang_export.h"
#include "unicode_properties.h"
#include "unicode_normalization.h"

void regexp_error(int code);
std::regex::flag_type get_flags(const char *flags);
std::regex_constants::match_flag_type get_match_flags(const char *flags);

extern "C" TSLANG_EXPORT size_t regexp_match_results_size(std::cmatch *cm)
{
    return static_cast<size_t>(cm->size());
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_prefix_length(std::cmatch *cm)
{
    return static_cast<size_t>(cm->prefix().length());
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_suffix_position(std::cmatch *cm)
{
    return static_cast<size_t>(cm->prefix().length() + cm->operator[](0).length());
}

extern "C" TSLANG_EXPORT void regexp_match_results_sub_match_str_copy_to(std::cmatch *cm, size_t subIndex, char *buffer, size_t count)
{
    cm->operator[](subIndex).str().copy(buffer, count);
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_sub_match_str_length(std::cmatch *cm, size_t subIndex)
{
    return cm->operator[](subIndex).str().size();
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_sub_match_position(std::cmatch *cm, size_t subIndex)
{
    // (not cm->position(): libc++ has no start to count from after a search that goes on, see get_match_flags_at)
    return static_cast<size_t>(cm->prefix().length() + (cm->operator[](subIndex).first - cm->operator[](0).first));
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_sub_match_length(std::cmatch *cm, size_t subIndex)
{
    return static_cast<size_t>(cm->length(subIndex));
}

extern "C" TSLANG_EXPORT char* regexp_match_results_format(std::cmatch *cm, const char *replacement) 
{
    auto result = cm->format(replacement);

    auto len = result.size();

    // new[], given back by regexp_free_string's delete[]
    char* buffer = new char[len + 1];

#ifdef _WIN32
    memcpy_s(buffer, len + 1, result.c_str(), len);
#else
    std::memcpy(buffer, result.c_str(), len);
#endif

    buffer[len] = 0;
    
    return buffer;    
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
    REGEXP_PROPERTY_IN_NEGATED_CLASS = 101,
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
// a byte sequence: each byte a range of values
using byte_sequence = std::vector<std::pair<uint32_t, uint32_t>>;

static void utf8_sequences(uint32_t lo, uint32_t hi, std::string &ascii, std::vector<byte_sequence> &sequences)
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
    byte_sequence sequence;
    for (int i = 0; i < count; i++)
        sequence.push_back({from[i], to[i]});
    sequences.push_back(sequence);
}

static std::string byte_range(const std::pair<uint32_t, uint32_t> &range)
{
    return range.first == range.second ? byte_escape(range.first) : byte_escape(range.first) + "-" + byte_escape(range.second);
}

// The sequences that start with `sequences[from..to)`'s byte at `depth` the same, as one pattern: those that end there
// one class of their last bytes, the others their next byte and the rest after it, by the bytes they share
// (TypeScriptCompiler#1986). An alternative a sequence each made `\p{L}` an alternation of hundreds: libc++ frees a
// pattern's states recursively, a frame a state, and that overflowed the 1 MB stack of an Emscripten debug link.
static std::string byte_trie(const std::vector<byte_sequence> &sequences, size_t from, size_t to, size_t depth)
{
    std::string lastBytes;
    std::vector<std::string> alternatives;
    size_t i = from;
    while (i < to)
    {
        if (sequences[i].size() == depth + 1)
        {
            lastBytes += byte_range(sequences[i][depth]);
            i++;
            continue;
        }

        // the run of sequences with this byte here and more after it
        size_t j = i;
        while (j < to && sequences[j].size() > depth + 1 && sequences[j][depth] == sequences[i][depth])
            j++;

        auto head = sequences[i][depth];
        auto byte = head.first == head.second ? byte_escape(head.first) : "[" + byte_range(head) + "]";
        auto rest = byte_trie(sequences, i, j, depth + 1);
        alternatives.push_back(byte + rest);
        i = j;
    }

    if (!lastBytes.empty())
        alternatives.insert(alternatives.begin(), "[" + lastBytes + "]");

    if (alternatives.size() == 1)
        return alternatives.front();

    std::string result = "(?:";
    for (size_t k = 0; k < alternatives.size(); k++)
    {
        if (k > 0)
            result += "|";
        result += alternatives[k];
    }

    return result + ")";
}

// `extra`: a class's other members, `[...]` without the brackets, matched as one byte as before
static std::string property_alternation(const code_point_ranges &ranges, const std::string &extra)
{
    std::string ascii = extra;
    std::vector<byte_sequence> sequences;
    for (const auto &range : ranges)
        utf8_sequences(range.first, range.second, ascii, sequences);

    // (sorted, so those that share their first bytes are together; a sequence's bytes are ranges that do not overlap
    // another's of the same length)
    std::sort(sequences.begin(), sequences.end());

    std::string result = "(?:";
    auto first = true;
    if (!ascii.empty())
    {
        result += "[" + ascii + "]";
        first = false;
    }

    // by their length first: a sequence of one length is never the start of one of another
    size_t i = 0;
    while (i < sequences.size())
    {
        size_t j = i;
        while (j < sequences.size() && sequences[j].size() == sequences[i].size())
            j++;
        if (!first)
            result += "|";
        result += byte_trie(sequences, i, j, 0);
        first = false;
        i = j;
    }

    // (an empty set: nothing matches)
    if (first)
        result += "[^\\s\\S]";
    return result + ")";
}

// `\p{...}` and `\P{...}` of a pattern with the u (or v) flag, in place; `[...\p{L}...]` is the alternation of the
// class's other members and the property's code points ([^...] with one is refused: a byte class can't hold them)
static std::string with_property_escapes(const std::string &source, const char *flags)
{
    if (!std::strchr(flags, 'u') && !std::strchr(flags, 'v'))
    {
        // without it `\p{L}` is `p{L}` (JavaScript's Annex B), which std::regex reads as `p` repeated
        std::string result;
        for (size_t i = 0; i < source.size(); i++)
        {
            if (source[i] == '\\' && i + 2 < source.size() && (source[i + 1] == 'p' || source[i + 1] == 'P') && source[i + 2] == '{')
            {
                const auto end = source.find('}', i);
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

            if (source[i] == '\\' && i + 1 < source.size())
            {
                result += source.substr(i, 2);
                i++;
                continue;
            }

            result += source[i];
        }

        return result;
    }
    if (source.find("\\p{") == std::string::npos && source.find("\\P{") == std::string::npos)
        return source;

    std::string result;
    for (size_t i = 0; i < source.size(); i++)
    {
        const auto c = source[i];
        if (c == '\\' && i + 1 < source.size())
        {
            if ((source[i + 1] == 'p' || source[i + 1] == 'P') && i + 2 < source.size() && source[i + 2] == '{')
            {
                const auto end = source.find('}', i);
                if (end == std::string::npos)
                    throw property_error{REGEXP_UNKNOWN_PROPERTY};
                auto ranges = property_ranges(source.substr(i + 3, end - i - 3));
                if (source[i + 1] == 'P')
                    ranges = complement(ranges);
                result += property_alternation(ranges, "");
                i = end;
                continue;
            }

            result += source.substr(i, 2);
            i++;
            continue;
        }

        if (c == '[')
        {
            // the class, to its `]`
            size_t j = i + 1;
            const auto negated = j < source.size() && source[j] == '^';
            if (negated)
                j++;
            std::string members;
            code_point_ranges ranges;
            auto hasProperty = false;
            for (; j < source.size() && source[j] != ']'; j++)
            {
                if (source[j] == '\\' && j + 1 < source.size())
                {
                    if ((source[j + 1] == 'p' || source[j + 1] == 'P') && j + 2 < source.size() && source[j + 2] == '{')
                    {
                        const auto end = source.find('}', j);
                        if (end == std::string::npos)
                            throw property_error{REGEXP_UNKNOWN_PROPERTY};
                        auto property = property_ranges(source.substr(j + 3, end - j - 3));
                        if (source[j + 1] == 'P')
                            property = complement(property);
                        ranges.insert(ranges.end(), property.begin(), property.end());
                        hasProperty = true;
                        j = end;
                        continue;
                    }

                    members += source.substr(j, 2);
                    j++;
                    continue;
                }

                members += source[j];
            }

            if (!hasProperty)
            {
                result += source.substr(i, j - i + 1);
                i = j;
                continue;
            }

            if (negated)
                throw property_error{REGEXP_PROPERTY_IN_NEGATED_CLASS};

            std::sort(ranges.begin(), ranges.end());
            code_point_ranges merged;
            for (const auto &range : ranges)
            {
                if (!merged.empty() && range.first <= merged.back().second + 1)
                    merged.back().second = std::max(merged.back().second, range.second);
                else
                    merged.push_back(range);
            }

            result += property_alternation(merged, members);
            i = j;
            continue;
        }

        result += c;
    }

    return result;
}

static std::regex make_regex(const char *expr, const char *flags)
{
    std::vector<std::string> names;
    std::string source;
    try
    {
        source = with_property_escapes(without_group_names(expr, names), flags);
    }
    catch (property_error &)
    {
        throw std::regex_error(std::regex_constants::error_ctype);
    }

    return std::regex(source, get_flags(flags));
}

// 0 of a pattern std::regex takes, else why not: 1-12 the engine's error (in the order of
// std::regex_constants::error_type), REGEXP_UNKNOWN_PROPERTY or REGEXP_PROPERTY_IN_NEGATED_CLASS (RegExp's constructor
// throws a SyntaxError with it)
extern "C" TSLANG_EXPORT int regexp_check(const char *expr, const char *flags)
{
    try
    {
        std::vector<std::string> names;
        std::regex(with_property_escapes(without_group_names(expr, names), flags), get_flags(flags));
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

// the search starts at `position` of `s`; the result is counted from there
extern "C" TSLANG_EXPORT int regexp_test(const char *expr, const char *flags, const char *s, size_t position)
{
    try
    {
        std::cmatch cm;
        if (std::regex_search(s + position, cm, make_regex(expr, flags), get_match_flags_at(flags, position)))
        {
            return static_cast<int>(regexp_match_results_suffix_position(&cm));
        }

        return -1;
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return -1;
}

extern "C" TSLANG_EXPORT std::cmatch *regexp_exec(const char *expr, const char *flags, const char *s, size_t position, std::cmatch *cm)
{
    // the results it makes here are the caller's only when it returns them: with no match, or a
    // pattern that is not one, they are given back, where they used to be lost
    std::cmatch *made = nullptr;
    try
    {
        if (cm == nullptr)
        {
            made = new std::cmatch();
            cm = made;
        }

        if (std::regex_search(s + position, *cm, make_regex(expr, flags), get_match_flags_at(flags, position)))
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
        std::string text(s);
        auto result = std::regex_replace(text, make_regex(expr, flags), replacement, get_match_flags(flags));
        
        auto len = result.size();

        char* buffer = new char[len + 1];

#ifdef _WIN32
        memcpy_s(buffer, len + 1, result.c_str(), len);
#else
        std::memcpy(buffer, result.c_str(), len);
#endif

        buffer[len] = 0;
        
        return buffer;
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return nullptr;
}

extern "C" TSLANG_EXPORT void regexp_free(std::cmatch *cm)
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
    auto result = std::regex_constants::match_default;
    auto str = std::string(flags);

    //result |= std::regex_constants::match_not_bol;
    //result |= std::regex_constants::match_not_eol;

    for (auto c : str) 
    {
        switch (c)
        {
            case 'm': 
                //result &= ~std::regex_constants::match_not_bol;
                //result &= ~std::regex_constants::match_not_eol;
                break;
        }
    }

    return result;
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
