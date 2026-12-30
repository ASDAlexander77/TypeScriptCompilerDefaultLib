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
#include "regex_engine.h"

void regexp_error(int code);

// What a match gives, the handle the library's RegExp holds: where each group starts and ends in the text, both null of
// one that took no part. `begin` is the start of the search, which the positions are counted from
struct RegexMatch
{
    const char *begin = nullptr;
    std::vector<regex_parser::capture_t> captures;

    size_t size() const
    {
        return captures.size();
    }

    // from the start of the search to the match
    size_t prefix() const
    {
        return static_cast<size_t>(captures[0].first - begin);
    }

    size_t length(size_t index) const
    {
        return index < captures.size() ? static_cast<size_t>(captures[index].second - captures[index].first) : 0;
    }

    size_t position(size_t index) const
    {
        const auto matched = index < captures.size() && captures[index].first;
        return static_cast<size_t>((matched ? captures[index].first : captures[0].second) - begin);
    }

    // whether the group took part in the match: `(a)?` of `/(a)?x/` on "x" did not
    bool matched(size_t index) const
    {
        return index < captures.size() && captures[index].first;
    }

    std::string text(size_t index) const
    {
        const auto matched = index < captures.size() && captures[index].first;
        return matched ? std::string(captures[index].first, captures[index].second) : std::string();
    }

    std::string format(const char *replacement) const
    {
        return regex_parser::format(captures, begin, replacement);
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
    if (cm->matched(subIndex))
        std::memcpy(buffer, cm->captures[subIndex].first, std::min(count, cm->length(subIndex)));
}

extern "C" TSLANG_EXPORT size_t regexp_match_results_sub_match_str_length(RegexMatch *cm, size_t subIndex)
{
    return cm->matched(subIndex) ? cm->length(subIndex) : 0;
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

// The compiled pattern: the engine's program (regex_engine.h). A property the tables do not have throws property_error,
// anything else that is wrong with the pattern std::regex_error
static std::shared_ptr<const regex_engine::Program> compile_pattern(const char *expr, const char *flags)
{
    std::vector<std::string> names;
    const std::string source = without_group_names(expr, names);
    const regex_parser::property_t property = [](const std::string &name) {
        regex_parser::ranges_t ranges;
        for (const auto &range : property_ranges(name))
            ranges.push_back({static_cast<uint32_t>(range.first), static_cast<uint32_t>(range.second)});
        return ranges;
    };
    return regex_engine::compile(source, flags, property);
}

// The patterns a thread matched with last, ready for its next match (#212). A RegExp has only its source and flags to give
// at each call: they are compared with those of the thread's last patterns, and nothing is locked or counted. A pattern a
// thread holds here lives as long as the thread does; a program making new ones without end keeps no more than these.
struct ReadyPattern
{
    std::string expr;
    std::string flags;
    std::shared_ptr<const regex_engine::Program> program;
};

// a property error as std::regex's
static const regex_engine::Program &ready_pattern(const char *expr, const char *flags)
{
    constexpr size_t most = 16;
    thread_local ReadyPattern ready[most];
    thread_local size_t last = 0;
    thread_local size_t oldest = 0;
    if (ready[last].program && ready[last].expr == expr && ready[last].flags == flags)
        return *ready[last].program;
    for (size_t index = 0; index < most; index++)
    {
        const auto &entry = ready[index];
        if (entry.program && entry.expr == expr && entry.flags == flags)
        {
            last = index;
            return *entry.program;
        }
    }

    ReadyPattern made;
    made.expr = expr;
    made.flags = flags;
    try
    {
        made.program = compile_pattern(expr, flags);
    }
    catch (property_error &)
    {
        throw std::regex_error(std::regex_constants::error_ctype);
    }

    last = oldest;
    oldest = (oldest + 1) % most;
    ready[last] = std::move(made);
    return *ready[last].program;
}

// the thread's: the room of a match's stack and groups is asked for once, not at each call
static regex_engine::Machine &ready_machine()
{
    thread_local regex_engine::Machine machine;
    return machine;
}

// 0 of a pattern the engine takes, else why not: 1-12 the error (in the order of std::regex_constants::error_type), or
// REGEXP_UNKNOWN_PROPERTY (RegExp's constructor throws a SyntaxError with it)
extern "C" TSLANG_EXPORT int regexp_check(const char *expr, const char *flags)
{
    try
    {
        compile_pattern(expr, flags);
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

// A RegExp's handle: the compiled program of its pattern, for its matches to give in place of the source and flags, which
// each call found the program by (#212). The programs are kept for the program's life, one for a source and flags, so a
// handle needs no owner and is good in every thread. No more than these are kept: past them there is no handle (null), and
// a RegExp without one gives its source and flags as before. Null too of a pattern that is not one: regexp_check says why.
extern "C" TSLANG_EXPORT const regex_engine::Program *regexp_program(const char *expr, const char *flags)
{
    constexpr size_t most = 1024;
    static auto *guard = new std::mutex();
    static auto *kept = new std::unordered_map<std::string, std::shared_ptr<const regex_engine::Program>>();
    // The thread's last ones, by the address of the source: a literal in a loop, `/\w/.test(c)`, makes a RegExp at each turn,
    // and the lock, the key and its hash took longer than the match. (The texts are compared: another source may be at
    // the address by now.)
    struct Last
    {
        const std::string *key;
        size_t flagsAt;
        const regex_engine::Program *program;
    };
    constexpr size_t lasts = 16;
    thread_local Last last[lasts] = {};
    auto &recent = last[(reinterpret_cast<uintptr_t>(expr) >> 3) % lasts];
    if (recent.key && std::strcmp(recent.key->c_str(), expr) == 0 && std::strcmp(recent.key->c_str() + recent.flagsAt, flags) == 0)
        return recent.program;
    try
    {
        auto key = std::string(expr) + '\0' + flags;
        {
            std::lock_guard<std::mutex> lock(*guard);
            const auto found = kept->find(key);
            if (found != kept->end())
            {
                // (the map keeps its keys and programs where they are, for good)
                recent = {&found->first, std::strlen(expr) + 1, found->second.get()};
                return recent.program;
            }

            if (kept->size() >= most)
                return nullptr;
        }

        auto made = compile_pattern(expr, flags);
        std::lock_guard<std::mutex> lock(*guard);
        if (kept->size() >= most)
            return nullptr;
        // (another thread may have made it meanwhile: its program is the one kept)
        return kept->emplace(std::move(key), std::move(made)).first->second.get();
    }
    catch (...)
    {
        return nullptr;
    }
}

static int test_with(const regex_engine::Program &pattern, const char *s, size_t position, size_t length)
{
    if (position > length)
        return -1;

    auto &machine = ready_machine();
    return machine.search(pattern, s, s + length, position) ? static_cast<int>(machine.captures[0].second - (s + position)) : -1;
}

// what the thread's last search gave back (regexp_free), for its next: each exec makes one and gives it back
static std::unique_ptr<RegexMatch> &kept_match()
{
    thread_local std::unique_ptr<RegexMatch> kept;
    return kept;
}

static RegexMatch *exec_with(const regex_engine::Program &pattern, const char *s, size_t position, RegexMatch *cm, size_t length)
{
    if (position > length)
        return nullptr;

    auto &machine = ready_machine();
    if (!machine.search(pattern, s, s + length, position))
        return nullptr;

    // the results it makes here are the caller's only when it returns them
    if (cm == nullptr)
        cm = kept_match() ? kept_match().release() : new RegexMatch();
    cm->begin = s + position;
    cm->captures = machine.captures;
    return cm;
}

static char *replace_with(const regex_engine::Program &pattern, bool everyMatch, const char *s, const char *replacement)
{
    auto &machine = ready_machine();
    const auto length = std::strlen(s);
    const auto replacementLength = std::strlen(replacement);
    std::string result;
    result.reserve(length);
    size_t copied = 0;
    size_t position = 0;
    while (position <= length && machine.search(pattern, s, s + length, position))
    {
        const auto start = static_cast<size_t>(machine.captures[0].first - s);
        const auto end = static_cast<size_t>(machine.captures[0].second - s);
        result.append(s + copied, start - copied);
        regex_parser::format_to(result, machine.captures, s, replacement, replacementLength);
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
            regex_parser::read_forward(next, s + length);
            position = static_cast<size_t>(next - s);
        }
    }

    result.append(s + copied, length - copied);
    return given_string(result);
}

// the search starts at `position` of `s`; the result is counted from there. `length` is the text's, which the string
// keeps: the end of the text is not looked for at each call. `kind` is what the caller knows of the text (ASCII or not),
// which the engine does not need
extern "C" TSLANG_EXPORT int regexp_test(const char *expr, const char *flags, const char *s, size_t position, size_t length, int kind)
{
    (void)kind;
    try
    {
        return test_with(ready_pattern(expr, flags), s, position, length);
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return -1;
}

// ...by the RegExp's handle (regexp_program)
extern "C" TSLANG_EXPORT int regexp_program_test(const regex_engine::Program *program, const char *s, size_t position, size_t length)
{
    try
    {
        return test_with(*program, s, position, length);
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
    (void)kind;
    try
    {
        return exec_with(ready_pattern(expr, flags), s, position, cm, length);
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return nullptr;
}

extern "C" TSLANG_EXPORT RegexMatch *regexp_program_exec(const regex_engine::Program *program, const char *s, size_t position,
                                                         RegexMatch *cm, size_t length)
{
    try
    {
        return exec_with(*program, s, position, cm, length);
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return nullptr;
}

extern "C" TSLANG_EXPORT char* regexp_replace(const char *expr, const char *flags, const char *s, const char* replacement)
{
    try
    {
        return replace_with(ready_pattern(expr, flags), std::strchr(flags, 'g') != nullptr, s, replacement);
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return nullptr;
}

// `everyMatch`: the pattern has the g flag
extern "C" TSLANG_EXPORT char *regexp_program_replace(const regex_engine::Program *program, int everyMatch, const char *s,
                                                      const char *replacement)
{
    try
    {
        return replace_with(*program, everyMatch != 0, s, replacement);
    }
    catch (std::regex_error &e)
    {
        regexp_error(e.code());
    }

    return nullptr;
}

extern "C" TSLANG_EXPORT void regexp_free(RegexMatch *cm)
{
    if (cm == nullptr)
        return;

    auto &kept = kept_match();
    if (kept)
        delete cm;
    else
        kept.reset(cm);
}

extern "C" TSLANG_EXPORT void regexp_free_string(char *c)
{
    delete[] c;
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
