#ifndef TSLANG_REGEX_PARSER_H
#define TSLANG_REGEX_PARSER_H

// The parser of the library's regular expressions: a pattern's text to its tree, which regex_engine.h compiles and matches
// (TypeScriptCompilerDefaultLib#212; it was written for the patterns std::regex could not take, those with a lookbehind,
// TypeScriptCompiler#2170). It follows the ECMAScript specification. A character is a whole UTF-8 sequence. Errors are
// std::regex_error, which the callers already handle.

#include <cstdint>
#include <cstring>
#include <algorithm>
#include <functional>
#include <memory>
#include <regex>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace regex_parser
{

using ranges_t = std::vector<std::pair<uint32_t, uint32_t>>;
using property_t = std::function<ranges_t(const std::string &)>;

struct Node
{
    enum Kind
    {
        Set,
        LineStart,
        LineEnd,
        WordBoundary,
        Sequence,
        Alternation,
        Group,
        Repeat,
        BackReference,
        Look
    };

    Kind kind;
    std::vector<std::unique_ptr<Node>> children;
    ranges_t ranges;        // Set
    bool negated = false;   // Set, WordBoundary, Look
    bool behind = false;    // Look
    int group = 0;          // Group (0: it captures nothing), BackReference
    int firstGroup = 0;     // Repeat: the captures inside it, given up at each turn
    int lastGroup = 0;
    size_t least = 0;       // Repeat
    size_t most = SIZE_MAX;
    bool greedy = true;

    explicit Node(Kind kind) : kind(kind)
    {
    }
};

using NodePtr = std::unique_ptr<Node>;

// of a capture: where it starts and ends, both null when it took no part
using capture_t = std::pair<const char *, const char *>;

inline uint32_t read_forward(const char *&at, const char *end)
{
    const auto lead = static_cast<unsigned char>(*at++);
    auto more = lead >= 0xF0 ? 3 : lead >= 0xE0 ? 2 : lead >= 0xC0 ? 1 : 0;
    auto value = static_cast<uint32_t>(more == 3 ? lead & 7 : more == 2 ? lead & 15 : more == 1 ? lead & 31 : lead);
    while (more-- > 0 && at < end && (static_cast<unsigned char>(*at) & 0xC0) == 0x80)
        value = (value << 6) | (static_cast<unsigned char>(*at++) & 63);
    return value;
}

inline uint32_t read_backward(const char *&at, const char *begin)
{
    do
    {
        at--;
    } while (at > begin && (static_cast<unsigned char>(*at) & 0xC0) == 0x80);

    auto from = at;
    return read_forward(from, from + 4);
}

inline uint32_t fold(uint32_t c)
{
    return c >= 'A' && c <= 'Z' ? c + 32 : c;
}

inline bool is_line_end(uint32_t c)
{
    return c == '\n' || c == '\r' || c == 0x2028 || c == 0x2029;
}

inline bool is_word(uint32_t c)
{
    return (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c == '_';
}

class Parser
{
    const std::string &source;
    const property_t &property;
    size_t at = 0;
    bool unicode;
    bool dotAll;

    [[noreturn]] static void fail(std::regex_constants::error_type code)
    {
        throw std::regex_error(code);
    }

    bool has(const char *text) const
    {
        return source.compare(at, std::strlen(text), text) == 0;
    }

    uint32_t next()
    {
        const char *from = source.data() + at;
        const char *here = from;
        const auto value = read_forward(here, source.data() + source.size());
        at += static_cast<size_t>(here - from);
        return value;
    }

    static ranges_t complement(ranges_t given)
    {
        std::sort(given.begin(), given.end());
        ranges_t result;
        uint32_t from = 0;
        for (const auto &range : given)
        {
            if (range.first > from)
                result.push_back({from, range.first - 1});
            if (range.second + 1 > from)
                from = range.second + 1;
        }

        if (from <= 0x10FFFF)
            result.push_back({from, 0x10FFFF});
        return result;
    }

    // `\d`, `\w`, `\s`, `\p{...}` and their opposites, after the backslash
    bool class_escape(ranges_t &ranges)
    {
        if (at >= source.size())
            return false;
        const auto c = source[at];
        ranges_t made;
        switch (c)
        {
        case 'd':
        case 'D':
            made = {{'0', '9'}};
            break;
        case 'w':
        case 'W':
            made = {{'0', '9'}, {'A', 'Z'}, {'_', '_'}, {'a', 'z'}};
            break;
        case 's':
        case 'S':
            made = {{9, 13},           {32, 32},         {0xA0, 0xA0},     {0x1680, 0x1680}, {0x2000, 0x200A}, {0x2028, 0x2029},
                    {0x202F, 0x202F}, {0x205F, 0x205F}, {0x3000, 0x3000}, {0xFEFF, 0xFEFF}};
            break;
        case 'p':
        case 'P': {
            const auto end = unicode && at + 1 < source.size() && source[at + 1] == '{' ? source.find('}', at) : std::string::npos;
            if (end == std::string::npos)
                return false;
            made = property(source.substr(at + 2, end - at - 2));
            at = end;
            break;
        }
        default:
            return false;
        }

        at++;
        if (c == 'D' || c == 'W' || c == 'S' || c == 'P')
            made = complement(made);
        ranges.insert(ranges.end(), made.begin(), made.end());
        return true;
    }

    bool hexadecimal(size_t from, size_t count, uint32_t &value) const
    {
        if (count == 0 || from + count > source.size())
            return false;
        value = 0;
        for (size_t i = from; i < from + count; i++)
        {
            const auto c = source[i];
            const auto digit = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1;
            if (digit < 0)
                return false;
            value = value * 16 + static_cast<uint32_t>(digit);
        }

        return true;
    }

    // the character an escape is, after the backslash
    uint32_t character_escape(bool inClass)
    {
        if (at >= source.size())
            fail(std::regex_constants::error_escape);
        uint32_t value = 0;
        switch (source[at])
        {
        case 'n':
            at++;
            return '\n';
        case 'r':
            at++;
            return '\r';
        case 't':
            at++;
            return '\t';
        case 'v':
            at++;
            return '\v';
        case 'f':
            at++;
            return '\f';
        case '0':
            at++;
            return 0;
        case 'b':
            if (inClass)
            {
                at++;
                return '\b';
            }
            break;
        case 'c':
            if (at + 1 < source.size() && is_word(static_cast<unsigned char>(source[at + 1])))
            {
                at += 2;
                return static_cast<uint32_t>(source[at - 1]) % 32;
            }
            break;
        case 'x':
            if (hexadecimal(at + 1, 2, value))
            {
                at += 3;
                return value;
            }
            break;
        case 'u':
            if (hexadecimal(at + 1, 4, value))
            {
                at += 5;
                uint32_t low = 0;
                if (value >= 0xD800 && value < 0xDC00 && has("\\u") && hexadecimal(at + 2, 4, low) && low >= 0xDC00 && low < 0xE000)
                {
                    at += 6;
                    value = 0x10000 + ((value - 0xD800) << 10) + (low - 0xDC00);
                }

                return value;
            }

            if (unicode && at + 1 < source.size() && source[at + 1] == '{')
            {
                const auto end = source.find('}', at);
                if (end != std::string::npos && hexadecimal(at + 2, end - at - 2, value))
                {
                    at = end + 1;
                    return value;
                }
            }
            break;
        default:
            break;
        }

        return next();
    }

    NodePtr set_of(ranges_t ranges, bool negated = false)
    {
        auto node = std::make_unique<Node>(Node::Set);
        node->ranges = std::move(ranges);
        node->negated = negated;
        return node;
    }

    // after the `[`
    NodePtr character_class()
    {
        const auto negated = at < source.size() && source[at] == '^';
        if (negated)
            at++;
        ranges_t ranges;
        // one member: true of a character, false of a set (`\d`), which starts no range
        auto member = [&](uint32_t &value) {
            if (source[at] == '\\')
            {
                at++;
                if (class_escape(ranges))
                    return false;
                value = character_escape(true);
                return true;
            }

            value = next();
            return true;
        };
        while (at < source.size() && source[at] != ']')
        {
            uint32_t from = 0;
            if (!member(from))
                continue;
            if (at + 1 < source.size() && source[at] == '-' && source[at + 1] != ']')
            {
                at++;
                uint32_t to = 0;
                if (!member(to))
                {
                    ranges.push_back({from, from});
                    ranges.push_back({'-', '-'});
                    continue;
                }

                if (to < from)
                    fail(std::regex_constants::error_range);
                ranges.push_back({from, to});
                continue;
            }

            ranges.push_back({from, from});
        }

        if (at >= source.size())
            fail(std::regex_constants::error_brack);
        at++;
        return set_of(std::move(ranges), negated);
    }

    NodePtr atom()
    {
        const auto c = source[at];
        switch (c)
        {
        case '^':
            at++;
            return std::make_unique<Node>(Node::LineStart);
        case '$':
            at++;
            return std::make_unique<Node>(Node::LineEnd);
        case '.':
            at++;
            return dotAll ? set_of({}, true) : set_of({{'\n', '\n'}, {'\r', '\r'}, {0x2028, 0x2029}}, true);
        case '[':
            at++;
            return character_class();
        case '*':
        case '+':
        case '?':
            fail(std::regex_constants::error_badrepeat);
        case '(': {
            NodePtr node;
            auto look = [&](size_t length, bool behind, bool negated) {
                at += length;
                node = std::make_unique<Node>(Node::Look);
                node->behind = behind;
                node->negated = negated;
            };
            if (has("(?="))
                look(3, false, false);
            else if (has("(?!"))
                look(3, false, true);
            else if (has("(?<="))
                look(4, true, false);
            else if (has("(?<!"))
                look(4, true, true);
            else
            {
                node = std::make_unique<Node>(Node::Group);
                if (has("(?:"))
                    at += 3;
                else if (has("(?"))
                    fail(std::regex_constants::error_paren);
                else
                {
                    at++;
                    node->group = ++groups;
                }
            }

            node->children.push_back(alternation());
            if (at >= source.size())
                fail(std::regex_constants::error_paren);
            at++;
            return node;
        }
        case '\\': {
            at++;
            if (at >= source.size())
                fail(std::regex_constants::error_escape);
            const auto escaped = source[at];
            if (escaped == 'b' || escaped == 'B')
            {
                at++;
                auto node = std::make_unique<Node>(Node::WordBoundary);
                node->negated = escaped == 'B';
                return node;
            }

            if (escaped >= '1' && escaped <= '9')
            {
                auto node = std::make_unique<Node>(Node::BackReference);
                while (at < source.size() && source[at] >= '0' && source[at] <= '9' && node->group < 100000)
                    node->group = node->group * 10 + (source[at++] - '0');
                highestReference = std::max(highestReference, node->group);
                return node;
            }

            ranges_t ranges;
            if (class_escape(ranges))
                return set_of(std::move(ranges));
            const auto value = character_escape(false);
            return set_of({{value, value}});
        }
        default: {
            const auto value = next();
            return set_of({{value, value}});
        }
        }
    }

    // `{2}`, `{2,}`, `{2,5}`; anything else is the character `{`
    bool braces(size_t &least, size_t &most)
    {
        auto i = at + 1;
        auto number = [&](size_t &value) {
            const auto from = i;
            value = 0;
            while (i < source.size() && source[i] >= '0' && source[i] <= '9')
            {
                value = std::min<size_t>(value * 10 + static_cast<size_t>(source[i] - '0'), 1000000);
                i++;
            }

            return i > from;
        };
        if (!number(least))
            return false;
        most = least;
        if (i < source.size() && source[i] == ',')
        {
            i++;
            if (!number(most))
                most = SIZE_MAX;
        }

        if (i >= source.size() || source[i] != '}')
            return false;
        at = i + 1;
        return true;
    }

    NodePtr term()
    {
        const auto groupsBefore = groups;
        auto node = atom();
        if (at >= source.size())
            return node;
        size_t least = 0;
        size_t most = SIZE_MAX;
        const auto c = source[at];
        if (c == '*')
            at++;
        else if (c == '+')
        {
            least = 1;
            at++;
        }
        else if (c == '?')
        {
            most = 1;
            at++;
        }
        else if (c != '{' || !braces(least, most))
            return node;

        if (most < least)
            fail(std::regex_constants::error_badbrace);
        if (node->kind == Node::LineStart || node->kind == Node::LineEnd || node->kind == Node::WordBoundary
            || (node->kind == Node::Look && node->behind))
            fail(std::regex_constants::error_badrepeat);
        auto repeat = std::make_unique<Node>(Node::Repeat);
        repeat->least = least;
        repeat->most = most;
        repeat->firstGroup = groupsBefore + 1;
        repeat->lastGroup = groups;
        if (at < source.size() && source[at] == '?')
        {
            repeat->greedy = false;
            at++;
        }

        repeat->children.push_back(std::move(node));
        return repeat;
    }

    NodePtr alternation()
    {
        auto choices = std::make_unique<Node>(Node::Alternation);
        for (;;)
        {
            auto sequence = std::make_unique<Node>(Node::Sequence);
            while (at < source.size() && source[at] != '|' && source[at] != ')')
                sequence->children.push_back(term());
            choices->children.push_back(std::move(sequence));
            if (at >= source.size() || source[at] != '|')
                break;
            at++;
        }

        if (choices->children.size() == 1)
            return std::move(choices->children.front());
        return choices;
    }

  public:
    int groups = 0;
    int highestReference = 0;

    Parser(const std::string &source, const char *flags, const property_t &property)
        : source(source), property(property), unicode(std::strchr(flags, 'u') || std::strchr(flags, 'v')),
          dotAll(std::strchr(flags, 's') != nullptr)
    {
    }

    NodePtr parse()
    {
        auto root = alternation();
        if (at < source.size())
            fail(std::regex_constants::error_paren);
        if (highestReference > groups)
            fail(std::regex_constants::error_backref);
        return root;
    }
};

// `$&`, `$1`, `` $` ``, `$'` and `$$` of a replacement
// `replacement` of `length` bytes with its `$` forms filled in from the match, added to `result` (a replace adds each
// match's to the text it makes: no string is made for one)
inline void format_to(std::string &result, const std::vector<capture_t> &captures, const char *begin, const char *replacement,
                      size_t length)
{
    const std::string_view text(replacement, length);
    // (no `$` in it: as it is)
    if (text.find('$') == std::string_view::npos)
    {
        result.append(replacement, length);
        return;
    }

    for (size_t i = 0; i < text.size(); i++)
    {
        const auto c = i + 1 < text.size() ? text[i + 1] : '\0';
        if (text[i] != '$' || c == '\0')
        {
            result += text[i];
            continue;
        }

        if (c == '$')
        {
            result += '$';
            i++;
        }
        else if (c == '&')
        {
            result.append(captures[0].first, captures[0].second);
            i++;
        }
        else if (c == '`')
        {
            result.append(begin, captures[0].first);
            i++;
        }
        else if (c == '\'')
        {
            result += captures[0].second;
            i++;
        }
        else if (c >= '0' && c <= '9')
        {
            auto group = static_cast<size_t>(c - '0');
            size_t length = 1;
            if (i + 2 < text.size() && text[i + 2] >= '0' && text[i + 2] <= '9')
            {
                const auto two = group * 10 + static_cast<size_t>(text[i + 2] - '0');
                if (two > 0 && two < captures.size())
                {
                    group = two;
                    length = 2;
                }
            }

            if (group == 0 || group >= captures.size())
            {
                result += '$';
                continue;
            }

            if (captures[group].first)
                result.append(captures[group].first, captures[group].second);
            i += length;
        }
        else
        {
            result += '$';
        }
    }
}

inline std::string format(const std::vector<capture_t> &captures, const char *begin, const char *replacement)
{
    std::string result;
    format_to(result, captures, begin, replacement, std::strlen(replacement));
    return result;
}

} // namespace regex_parser

#endif // TSLANG_REGEX_PARSER_H
