#ifndef TSLANG_REGEX_LOOKBEHIND_H
#define TSLANG_REGEX_LOOKBEHIND_H

// A small backtracking matcher for the patterns std::regex cannot take: those with a lookbehind, `(?<=a)b` and `(?<!a)b`
// (TypeScriptCompiler#2170). Every other pattern stays with std::regex. It follows the ECMAScript specification: a node is
// matched in a direction, and a lookbehind's body is matched backwards from where the match stands. A character is a whole
// UTF-8 sequence. Errors are std::regex_error, which the callers already handle.

#include <cstdint>
#include <cstring>
#include <functional>
#include <memory>
#include <regex>
#include <string>
#include <utility>
#include <vector>

namespace lookbehind
{

using ranges_t = std::vector<std::pair<uint32_t, uint32_t>>;
using property_t = std::function<ranges_t(const std::string &)>;

// a `(?<=` or `(?<!` outside a class
inline bool is_needed(const std::string &source)
{
    auto inClass = false;
    for (size_t i = 0; i < source.size(); i++)
    {
        const auto c = source[i];
        if (c == '\\')
            i++;
        else if (c == '[')
            inClass = true;
        else if (c == ']')
            inClass = false;
        else if (!inClass && (source.compare(i, 4, "(?<=") == 0 || source.compare(i, 4, "(?<!") == 0))
            return true;
    }

    return false;
}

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

class Matcher
{
    using Continuation = std::function<bool(const char *)>;

    // (a frame of matching a repeated group: past this many the pattern is given up, as std::regex gives one up, not the stack)
    static constexpr int MaximumDepth = 6000;

    const char *begin;
    const char *end;
    bool ignoreCase;
    bool multiline;
    int depth = 0;

    struct Deeper
    {
        int &depth;
        explicit Deeper(int &depth) : depth(depth)
        {
            if (++depth > MaximumDepth)
            {
                --depth;
                throw std::regex_error(std::regex_constants::error_stack);
            }
        }
        ~Deeper()
        {
            --depth;
        }
    };

    bool in_set(const Node &node, uint32_t c) const
    {
        auto holds = [&](uint32_t value) {
            for (const auto &range : node.ranges)
            {
                if (value >= range.first && value <= range.second)
                    return true;
            }

            return false;
        };
        auto found = holds(c);
        if (!found && ignoreCase)
        {
            const auto lower = fold(c);
            found = holds(lower) || (lower >= 'a' && lower <= 'z' && holds(lower - 32));
        }

        return found != node.negated;
    }

    // one character of a set, in the direction; moves `at` where it takes one
    bool step(const Node &node, const char *&at, bool backward) const
    {
        if (backward ? at == begin : at == end)
            return false;
        auto after = at;
        const auto c = backward ? read_backward(after, begin) : read_forward(after, end);
        if (!in_set(node, c))
            return false;
        at = after;
        return true;
    }

    bool word_at(const char *at) const
    {
        return at >= begin && at < end && is_word(static_cast<unsigned char>(*at));
    }

    bool sequence(const Node &node, size_t index, const char *at, bool backward, const Continuation &next)
    {
        if (index == node.children.size())
            return next(at);
        const auto &child = *node.children[backward ? node.children.size() - 1 - index : index];
        return match(child, at, backward, [&](const char *after) { return sequence(node, index + 1, after, backward, next); });
    }

    // a set repeated: counted in a loop, however long the text
    bool repeat_set(const Node &node, const char *at, bool backward, const Continuation &next)
    {
        const auto &set = *node.children.front();
        size_t count = 0;
        for (; count < node.least; count++)
        {
            if (!step(set, at, backward))
                return false;
        }

        if (!node.greedy)
        {
            for (;; count++)
            {
                if (next(at))
                    return true;
                if (count >= node.most || !step(set, at, backward))
                    return false;
            }
        }

        const auto least = at;
        while (count < node.most && step(set, at, backward))
            count++;
        for (;;)
        {
            if (next(at))
                return true;
            if (at == least)
                return false;
            if (backward)
                read_forward(at, end);
            else
                read_backward(at, begin);
        }
    }

    bool repeat(const Node &node, size_t count, const char *at, bool backward, const Continuation &next)
    {
        auto again = [&]() {
            if (count >= node.most)
                return false;
            const std::vector<capture_t> saved(captures);
            for (auto group = node.firstGroup; group <= node.lastGroup; group++)
                captures[static_cast<size_t>(group)] = {nullptr, nullptr};
            const auto matched = match(*node.children.front(), at, backward, [&](const char *after) {
                // (a turn that took nothing adds nothing: it would go on for ever)
                if (after == at && count >= node.least)
                    return false;
                return repeat(node, count + 1, after, backward, next);
            });
            if (!matched)
                captures = saved;
            return matched;
        };
        if (count < node.least)
            return again();
        return node.greedy ? again() || next(at) : next(at) || again();
    }

    bool match(const Node &node, const char *at, bool backward, const Continuation &next)
    {
        Deeper deeper(depth);
        switch (node.kind)
        {
        case Node::Set:
            return step(node, at, backward) && next(at);
        case Node::LineStart:
            return (at == begin || (multiline && is_line_end(static_cast<unsigned char>(at[-1])))) && next(at);
        case Node::LineEnd:
            return (at == end || (multiline && is_line_end(static_cast<unsigned char>(*at)))) && next(at);
        case Node::WordBoundary:
            return ((word_at(at - 1) != word_at(at)) != node.negated) && next(at);
        case Node::Sequence:
            return sequence(node, 0, at, backward, next);
        case Node::Alternation:
            for (const auto &choice : node.children)
            {
                if (match(*choice, at, backward, next))
                    return true;
            }

            return false;
        case Node::Group: {
            if (node.group == 0)
                return match(*node.children.front(), at, backward, next);
            const auto index = static_cast<size_t>(node.group);
            return match(*node.children.front(), at, backward, [&](const char *after) {
                const auto saved = captures[index];
                captures[index] = backward ? capture_t{after, at} : capture_t{at, after};
                if (next(after))
                    return true;
                captures[index] = saved;
                return false;
            });
        }
        case Node::Repeat:
            return node.children.front()->kind == Node::Set ? repeat_set(node, at, backward, next) : repeat(node, 0, at, backward, next);
        case Node::BackReference: {
            const auto captured = captures[static_cast<size_t>(node.group)];
            if (!captured.first)
                return next(at);
            const auto length = captured.second - captured.first;
            if (backward ? at - begin < length : end - at < length)
                return false;
            const auto from = backward ? at - length : at;
            for (std::ptrdiff_t i = 0; i < length; i++)
            {
                const auto left = static_cast<unsigned char>(from[i]);
                const auto right = static_cast<unsigned char>(captured.first[i]);
                if (left != right && (!ignoreCase || fold(left) != fold(right)))
                    return false;
            }

            return next(backward ? from : at + length);
        }
        case Node::Look: {
            const std::vector<capture_t> saved(captures);
            const auto found = match(*node.children.front(), at, node.behind, [](const char *) { return true; });
            if (found == node.negated)
            {
                captures = saved;
                return false;
            }

            if (node.negated)
                captures = saved;
            if (next(at))
                return true;
            captures = saved;
            return false;
        }
        }

        return false;
    }

  public:
    std::vector<capture_t> captures;

    Matcher(const char *begin, const char *flags, int groups)
        : begin(begin), end(begin + std::strlen(begin)), ignoreCase(std::strchr(flags, 'i') != nullptr),
          multiline(std::strchr(flags, 'm') != nullptr), captures(static_cast<size_t>(groups) + 1)
    {
    }

    // the first match at `position` or after it
    bool search(const Node &root, size_t position)
    {
        for (auto start = begin + position;;)
        {
            captures.assign(captures.size(), {nullptr, nullptr});
            const char *finish = nullptr;
            if (match(root, start, false, [&](const char *after) {
                    finish = after;
                    return true;
                }))
            {
                captures[0] = {start, finish};
                return true;
            }

            if (start >= end)
                return false;
            read_forward(start, end);
        }
    }
};

// `$&`, `$1`, `` $` ``, `$'` and `$$` of a replacement
inline std::string format(const std::vector<capture_t> &captures, const char *begin, const char *replacement)
{
    std::string result;
    const std::string text(replacement);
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

    return result;
}

} // namespace lookbehind

#endif // TSLANG_REGEX_LOOKBEHIND_H
