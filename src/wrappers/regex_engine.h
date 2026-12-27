#ifndef TSLANG_REGEX_ENGINE_H
#define TSLANG_REGEX_ENGINE_H

// The library's regular expression engine (TypeScriptCompilerDefaultLib#212). A pattern is parsed by regex_parser.h's
// parser into its tree, which is compiled here into a flat program, and a match runs that program with a stack of its own for
// what it may come back to: nothing is called per node and nothing is allocated per match. It follows the ECMAScript
// specification as the tree matcher it replaces did: a node is matched in a direction, and a lookbehind's body backwards. A
// character is a whole UTF-8 sequence.
//
// What makes it fast where std::regex was not:
//  - a class is a table of bits for ASCII, read with the byte itself;
//  - a class repeated (`\d+`, `[a-z]*`, `.*`) is one instruction that counts in a loop, and when what follows it can not
//    start with a character of the class (`\d+z`, `\w+\s`), or nothing follows it, it gives nothing back;
//  - a search looks for where a match can start with a table of the bytes one can start with (memchr for one byte).

#include <cstdint>
#include <cstring>
#include <memory>
#include <regex>
#include <string>
#include <utility>
#include <vector>

#include "regex_parser.h"

namespace regex_engine
{

using regex_parser::capture_t;
using regex_parser::Node;
using regex_parser::ranges_t;
using regex_parser::read_backward;
using regex_parser::read_forward;

struct CharSet
{
    uint64_t bits[2] = {0, 0}; // of ASCII, the case and the negation in it
    ranges_t wide;             // past ASCII
    bool negated = false;
    bool anyWide = false; // a character past ASCII may be in it

    bool ascii(uint32_t c) const
    {
        return ((bits[c >> 6] >> (c & 63)) & 1) != 0;
    }

    bool has(uint32_t c) const
    {
        if (c < 128)
            return ascii(c);
        auto found = false;
        for (const auto &range : wide)
        {
            if (c >= range.first && c <= range.second)
            {
                found = true;
                break;
            }
        }

        return found != negated;
    }
};

inline CharSet make_set(const Node &node, bool ignoreCase)
{
    CharSet set;
    set.negated = node.negated;
    auto holds = [&](uint32_t value) {
        for (const auto &range : node.ranges)
        {
            if (value >= range.first && value <= range.second)
                return true;
        }

        return false;
    };
    for (uint32_t c = 0; c < 128; c++)
    {
        auto found = holds(c);
        if (!found && ignoreCase)
        {
            const auto lower = regex_parser::fold(c);
            found = holds(lower) || (lower >= 'a' && lower <= 'z' && holds(lower - 32));
        }

        if (found != node.negated)
            set.bits[c >> 6] |= uint64_t(1) << (c & 63);
    }

    for (const auto &range : node.ranges)
    {
        if (range.second >= 128)
            set.wide.push_back({range.first < 128 ? 128 : range.first, range.second});
    }

    set.anyWide = node.negated || !set.wide.empty();
    return set;
}

enum Op : uint8_t
{
    OpByte,       // a: the byte, forwards
    OpSet,        // a: the set
    OpLineStart,
    OpLineEnd,
    OpWordBoundary,
    OpJump,       // a: where
    OpSplit,      // a: first, b: then
    OpGroupStart, // a: the group
    OpGroupEnd,   // a: the group
    OpClear,      // a..b: the groups
    OpRepeatStart, // a: the counter
    OpRepeatCheck, // a: the counter, b: past the loop, x: least, y: most
    OpRepeatNext,  // a: the counter, b: its check, x: least
    OpSetRepeat,   // a: the set, x: least, y: most
    OpBackReference, // a: the group
    OpLook,        // a: past its body, which follows and ends with OpMatch
    OpMatch
};

enum : uint8_t
{
    Back = 1,
    Greedy = 2,
    Possessive = 4,
    Negated = 8
};

constexpr uint32_t NoLimit = UINT32_MAX;

struct Instr
{
    uint8_t op;
    uint8_t flags;
    uint32_t a;
    uint32_t b;
    uint32_t x;
    uint32_t y;
};

struct Program
{
    std::vector<Instr> code;
    std::vector<CharSet> sets;
    int groups = 0;
    uint32_t counters = 0;
    bool ignoreCase = false;
    bool multiline = false;
    // `^...` without the m flag: only at the start of the text
    bool startOnly = false;
    // a match starts with one of `first`'s bytes (`single`: with that byte, when it is one)
    bool filtered = false;
    bool first[256] = {};
    int single = -1;
};

class Compiler
{
    Program &program;

    uint32_t emit(Op op, uint8_t flags = 0, uint32_t a = 0, uint32_t b = 0, uint32_t x = 0, uint32_t y = 0)
    {
        program.code.push_back({static_cast<uint8_t>(op), flags, a, b, x, y});
        return static_cast<uint32_t>(program.code.size() - 1);
    }

    uint32_t here() const
    {
        return static_cast<uint32_t>(program.code.size());
    }

    static uint32_t limit(size_t count)
    {
        return count >= NoLimit ? NoLimit : static_cast<uint32_t>(count);
    }

    static void bytes_of(const CharSet &set, bool bytes[256])
    {
        for (uint32_t c = 0; c < 128; c++)
            bytes[c] = bytes[c] || set.ascii(c);
        if (set.anyWide)
        {
            for (uint32_t c = 128; c < 256; c++)
                bytes[c] = true;
        }
    }

    // The bytes a match of the node can start with, forwards, added to `bytes`. True: it can also take nothing, and what
    // follows it starts the match then
    bool first_of(const Node &node, bool bytes[256]) const
    {
        switch (node.kind)
        {
        case Node::Set:
            bytes_of(make_set(node, program.ignoreCase), bytes);
            return false;
        case Node::LineStart:
        case Node::LineEnd:
        case Node::WordBoundary:
        case Node::Look:
            return true;
        case Node::Sequence:
            for (const auto &child : node.children)
            {
                if (!first_of(*child, bytes))
                    return false;
            }

            return true;
        case Node::Alternation: {
            auto empty = false;
            for (const auto &child : node.children)
                empty = first_of(*child, bytes) || empty;
            return empty;
        }
        case Node::Group:
            return first_of(*node.children.front(), bytes);
        case Node::Repeat:
            if (node.most == 0)
                return true;
            return first_of(*node.children.front(), bytes) || node.least == 0;
        case Node::BackReference:
            // (whatever the group took)
            for (uint32_t c = 0; c < 256; c++)
                bytes[c] = true;
            return true;
        }

        return true;
    }

    // a set repeated gives nothing back when what follows cannot start with one of its characters
    bool gives_nothing_back(const CharSet &set, const Node *next, bool tail) const
    {
        if (!next)
            return tail;
        bool follows[256] = {};
        if (first_of(*next, follows))
            return false;
        bool own[256] = {};
        bytes_of(set, own);
        for (uint32_t c = 0; c < 256; c++)
        {
            if (own[c] && follows[c])
                return false;
        }

        return true;
    }

    // `next`: what is matched right after the node, when that is known; `tail`: nothing is, the match ends after it
    void compile(const Node &node, bool back, const Node *next, bool tail)
    {
        switch (node.kind)
        {
        case Node::Set: {
            if (!back && !node.negated && node.ranges.size() == 1 && node.ranges[0].first == node.ranges[0].second
                && node.ranges[0].first < 128)
            {
                const auto c = node.ranges[0].first;
                const auto letter = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
                if (!program.ignoreCase || !letter)
                {
                    emit(OpByte, 0, c);
                    return;
                }
            }

            program.sets.push_back(make_set(node, program.ignoreCase));
            emit(OpSet, back ? Back : 0, static_cast<uint32_t>(program.sets.size() - 1));
            return;
        }
        case Node::LineStart:
            emit(OpLineStart);
            return;
        case Node::LineEnd:
            emit(OpLineEnd);
            return;
        case Node::WordBoundary:
            emit(OpWordBoundary, node.negated ? Negated : 0);
            return;
        case Node::Sequence: {
            const auto count = node.children.size();
            for (size_t index = 0; index < count; index++)
            {
                if (back)
                {
                    compile(*node.children[count - 1 - index], true, nullptr, false);
                    continue;
                }

                const auto last = index + 1 == count;
                compile(*node.children[index], false, last ? next : node.children[index + 1].get(), last && tail);
            }

            return;
        }
        case Node::Alternation: {
            std::vector<uint32_t> jumps;
            const auto count = node.children.size();
            for (size_t index = 0; index < count; index++)
            {
                if (index + 1 == count)
                {
                    compile(*node.children[index], back, next, tail);
                    break;
                }

                const auto split = emit(OpSplit);
                program.code[split].a = here();
                compile(*node.children[index], back, next, tail);
                jumps.push_back(emit(OpJump));
                program.code[split].b = here();
            }

            for (const auto jump : jumps)
                program.code[jump].a = here();
            return;
        }
        case Node::Group:
            if (node.group == 0)
            {
                compile(*node.children.front(), back, next, tail);
                return;
            }

            emit(OpGroupStart, 0, static_cast<uint32_t>(node.group));
            compile(*node.children.front(), back, next, tail);
            emit(OpGroupEnd, back ? Back : 0, static_cast<uint32_t>(node.group));
            return;
        case Node::Repeat: {
            const auto &body = *node.children.front();
            const auto least = limit(node.least);
            const auto most = limit(node.most);
            if (body.kind == Node::Set)
            {
                program.sets.push_back(make_set(body, program.ignoreCase));
                uint8_t flags = (back ? Back : 0) | (node.greedy ? Greedy : 0);
                if (!back && node.greedy && gives_nothing_back(program.sets.back(), next, tail))
                    flags |= Possessive;
                emit(OpSetRepeat, flags, static_cast<uint32_t>(program.sets.size() - 1), 0, least, most);
                return;
            }

            const auto counter = program.counters++;
            emit(OpRepeatStart, 0, counter);
            const auto check = emit(OpRepeatCheck, node.greedy ? Greedy : 0, counter, 0, least, most);
            if (node.lastGroup >= node.firstGroup)
                emit(OpClear, 0, static_cast<uint32_t>(node.firstGroup), static_cast<uint32_t>(node.lastGroup));
            compile(body, back, nullptr, false);
            emit(OpRepeatNext, 0, counter, check, least);
            program.code[check].b = here();
            return;
        }
        case Node::BackReference:
            emit(OpBackReference, back ? Back : 0, static_cast<uint32_t>(node.group));
            return;
        case Node::Look: {
            const auto look = emit(OpLook, node.negated ? Negated : 0);
            compile(*node.children.front(), node.behind, nullptr, false);
            emit(OpMatch);
            program.code[look].a = here();
            return;
        }
        }
    }

  public:
    explicit Compiler(Program &program) : program(program)
    {
    }

    void compile(const Node &root)
    {
        compile(root, false, nullptr, true);
        emit(OpMatch);

        const auto *front = &root;
        while (front->kind == Node::Sequence && !front->children.empty())
            front = front->children.front().get();
        program.startOnly = front->kind == Node::LineStart && !program.multiline;

        bool bytes[256] = {};
        if (!first_of(root, bytes))
        {
            auto count = 0;
            for (uint32_t c = 0; c < 256; c++)
            {
                program.first[c] = bytes[c];
                if (bytes[c])
                {
                    count++;
                    program.single = static_cast<int>(c);
                }
            }

            program.filtered = count < 256;
            if (count != 1)
                program.single = -1;
        }
    }
};

inline std::unique_ptr<Program> compile(const std::string &source, const char *flags, const regex_parser::property_t &property)
{
    regex_parser::Parser parser(source, flags, property);
    const auto root = parser.parse();
    auto program = std::make_unique<Program>();
    program->groups = parser.groups;
    program->ignoreCase = std::strchr(flags, 'i') != nullptr;
    program->multiline = std::strchr(flags, 'm') != nullptr;
    Compiler compiler(*program);
    compiler.compile(*root);
    return program;
}

// One match's state. A thread keeps one and uses it again: its stack and tables keep their room
class Machine
{
    enum Kind : uint32_t
    {
        Choice,      // a: the instruction, p: where in the text
        UndoCapture, // a: the group, p and q: what it was
        UndoStart,   // a: the group, p: where it had started
        UndoCount,   // a: the counter, q: what it was
        UndoTurn,    // a: the counter, p: where its turn had started
        RepeatGreedy, // a: the instruction, p: where it stands, q: the least it must keep
        RepeatLazy    // a: the instruction, p: where it stands, q: how many it took
    };

    struct Frame
    {
        uint32_t kind;
        uint32_t a;
        const char *p;
        const char *q;
    };

    // (192 MB of what a match may come back to: past it the pattern is given up, as std::regex gave one up)
    static constexpr size_t MostFrames = 8u * 1024u * 1024u;

    std::vector<Frame> stack;
    std::vector<const char *> starts;
    std::vector<uint32_t> counts;
    std::vector<const char *> turns;
    const Program *program = nullptr;
    const char *begin = nullptr;
    const char *end = nullptr;
    const char *finish = nullptr;

    void push(uint32_t kind, uint32_t a, const char *p, const char *q)
    {
        if (stack.size() >= MostFrames)
            throw std::regex_error(std::regex_constants::error_stack);
        stack.push_back({kind, a, p, q});
    }

    static bool step(const CharSet &set, const char *&at, const char *begin, const char *end, bool back)
    {
        if (back)
        {
            if (at == begin)
                return false;
            auto after = at;
            if (!set.has(read_backward(after, begin)))
                return false;
            at = after;
            return true;
        }

        if (at == end)
            return false;
        const auto byte = static_cast<unsigned char>(*at);
        if (byte < 128)
        {
            if (!set.ascii(byte))
                return false;
            at++;
            return true;
        }

        auto after = at;
        if (!set.has(read_forward(after, end)))
            return false;
        at = after;
        return true;
    }

    bool word_at(const char *at) const
    {
        return at >= begin && at < end && regex_parser::is_word(static_cast<unsigned char>(*at));
    }

    void undo(const Frame &frame)
    {
        switch (frame.kind)
        {
        case UndoCapture:
            captures[frame.a] = {frame.p, frame.q};
            break;
        case UndoStart:
            starts[frame.a] = frame.p;
            break;
        case UndoCount:
            counts[frame.a] = static_cast<uint32_t>(reinterpret_cast<uintptr_t>(frame.q));
            break;
        case UndoTurn:
            turns[frame.a] = frame.p;
            break;
        default:
            break;
        }
    }

    // from `pc` at `at`, to an OpMatch: true there, `finish` is where. What it may come back to is on the stack above
    // `base`; false: all of it was tried, and undone
    bool run(uint32_t pc, const char *at, size_t base)
    {
        const auto *code = program->code.data();
        const auto *sets = program->sets.data();
        for (;;)
        {
            const auto &in = code[pc];
            switch (in.op)
            {
            case OpByte:
                if (at != end && static_cast<unsigned char>(*at) == in.a)
                {
                    at++;
                    pc++;
                    continue;
                }

                break;
            case OpSet:
                if (step(sets[in.a], at, begin, end, (in.flags & Back) != 0))
                {
                    pc++;
                    continue;
                }

                break;
            case OpLineStart:
                if (at == begin || (program->multiline && regex_parser::is_line_end(static_cast<unsigned char>(at[-1]))))
                {
                    pc++;
                    continue;
                }

                break;
            case OpLineEnd:
                if (at == end || (program->multiline && regex_parser::is_line_end(static_cast<unsigned char>(*at))))
                {
                    pc++;
                    continue;
                }

                break;
            case OpWordBoundary:
                if ((word_at(at - 1) != word_at(at)) != ((in.flags & Negated) != 0))
                {
                    pc++;
                    continue;
                }

                break;
            case OpJump:
                pc = in.a;
                continue;
            case OpSplit:
                push(Choice, in.b, at, nullptr);
                pc = in.a;
                continue;
            case OpGroupStart:
                push(UndoStart, in.a, starts[in.a], nullptr);
                starts[in.a] = at;
                pc++;
                continue;
            case OpGroupEnd:
                push(UndoCapture, in.a, captures[in.a].first, captures[in.a].second);
                captures[in.a] = (in.flags & Back) ? capture_t{at, starts[in.a]} : capture_t{starts[in.a], at};
                pc++;
                continue;
            case OpClear:
                for (auto group = in.a; group <= in.b; group++)
                {
                    if (captures[group].first)
                    {
                        push(UndoCapture, group, captures[group].first, captures[group].second);
                        captures[group] = {nullptr, nullptr};
                    }
                }

                pc++;
                continue;
            case OpRepeatStart:
                push(UndoCount, in.a, nullptr, reinterpret_cast<const char *>(static_cast<uintptr_t>(counts[in.a])));
                counts[in.a] = 0;
                pc++;
                continue;
            case OpRepeatCheck: {
                const auto count = counts[in.a];
                if (count >= in.x)
                {
                    if (count >= in.y)
                    {
                        pc = in.b;
                        continue;
                    }

                    if (!(in.flags & Greedy))
                    {
                        // past the loop first; another turn is what it comes back to
                        // (`q` says that the choice is a turn: it starts where the choice is taken up)
                        push(Choice, pc + 1, at, at);
                        pc = in.b;
                        continue;
                    }

                    push(Choice, in.b, at, nullptr);
                }

                push(UndoTurn, in.a, turns[in.a], nullptr);
                turns[in.a] = at;
                pc++;
                continue;
            }
            case OpRepeatNext: {
                // (a turn that took nothing adds nothing: it would go on for ever)
                const auto count = counts[in.a];
                if (at == turns[in.a] && count >= in.x)
                    break;
                push(UndoCount, in.a, nullptr, reinterpret_cast<const char *>(static_cast<uintptr_t>(count)));
                counts[in.a] = count + 1;
                pc = in.b;
                continue;
            }
            case OpSetRepeat: {
                const auto &set = sets[in.a];
                const auto back = (in.flags & Back) != 0;
                uint32_t count = 0;
                for (; count < in.x; count++)
                {
                    if (!step(set, at, begin, end, back))
                        break;
                }

                if (count < in.x)
                    break;
                if (!(in.flags & Greedy))
                {
                    if (count < in.y)
                        push(RepeatLazy, pc, at, reinterpret_cast<const char *>(static_cast<uintptr_t>(count)));
                    pc++;
                    continue;
                }

                const auto least = at;
                if (back)
                {
                    while (count < in.y && step(set, at, begin, end, true))
                        count++;
                }
                else
                {
                    // (ASCII: the byte itself, and the table)
                    while (count < in.y && at != end)
                    {
                        const auto byte = static_cast<unsigned char>(*at);
                        if (byte < 128)
                        {
                            if (!set.ascii(byte))
                                break;
                            at++;
                        }
                        else if (!step(set, at, begin, end, false))
                        {
                            break;
                        }

                        count++;
                    }
                }

                if (at != least && !(in.flags & Possessive))
                    push(RepeatGreedy, pc, at, least);
                pc++;
                continue;
            }
            case OpBackReference: {
                const auto captured = captures[in.a];
                if (!captured.first)
                {
                    pc++;
                    continue;
                }

                const auto back = (in.flags & Back) != 0;
                const auto length = captured.second - captured.first;
                if (back ? at - begin < length : end - at < length)
                    break;
                const auto from = back ? at - length : at;
                auto same = true;
                for (std::ptrdiff_t i = 0; i < length; i++)
                {
                    const auto left = static_cast<unsigned char>(from[i]);
                    const auto right = static_cast<unsigned char>(captured.first[i]);
                    if (left != right && (!program->ignoreCase || regex_parser::fold(left) != regex_parser::fold(right)))
                    {
                        same = false;
                        break;
                    }
                }

                if (!same)
                    break;
                at = back ? from : at + length;
                pc++;
                continue;
            }
            case OpLook: {
                const auto mark = stack.size();
                const auto negated = (in.flags & Negated) != 0;
                const auto found = run(pc + 1, at, mark);
                if (found)
                {
                    if (negated)
                    {
                        while (stack.size() > mark)
                        {
                            undo(stack.back());
                            stack.pop_back();
                        }

                        break;
                    }

                    // what it set is undone when the match comes back past here; what it could come back to is given up
                    auto kept = mark;
                    for (auto index = mark; index < stack.size(); index++)
                    {
                        const auto kind = stack[index].kind;
                        if (kind == UndoCapture || kind == UndoStart || kind == UndoCount || kind == UndoTurn)
                            stack[kept++] = stack[index];
                    }

                    stack.resize(kept);
                }
                else if (!negated)
                {
                    break;
                }

                pc = code[pc].a;
                continue;
            }
            case OpMatch:
                finish = at;
                return true;
            default:
                break;
            }

            // no match this way: back to the last choice
            for (;;)
            {
                if (stack.size() == base)
                    return false;
                auto &frame = stack.back();
                if (frame.kind == Choice)
                {
                    pc = frame.a;
                    at = frame.p;
                    // (a lazy loop's other turn: it starts here)
                    const auto turn = frame.q != nullptr;
                    stack.pop_back();
                    if (turn)
                    {
                        const auto counter = code[pc - 1].a;
                        push(UndoTurn, counter, turns[counter], nullptr);
                        turns[counter] = at;
                    }

                    break;
                }

                if (frame.kind == RepeatGreedy)
                {
                    const auto &repeat = code[frame.a];
                    if (repeat.flags & Back)
                        read_forward(frame.p, end);
                    else
                        read_backward(frame.p, begin);
                    pc = frame.a + 1;
                    at = frame.p;
                    if (frame.p == frame.q)
                        stack.pop_back();
                    break;
                }

                if (frame.kind == RepeatLazy)
                {
                    const auto &repeat = code[frame.a];
                    auto count = static_cast<uint32_t>(reinterpret_cast<uintptr_t>(frame.q));
                    if (!step(sets[repeat.a], frame.p, begin, end, (repeat.flags & Back) != 0))
                    {
                        stack.pop_back();
                        continue;
                    }

                    count++;
                    pc = frame.a + 1;
                    at = frame.p;
                    if (count >= repeat.y)
                        stack.pop_back();
                    else
                        frame.q = reinterpret_cast<const char *>(static_cast<uintptr_t>(count));
                    break;
                }

                undo(frame);
                stack.pop_back();
            }
        }
    }

  public:
    std::vector<capture_t> captures;

    // the first match in [text, textEnd) at `position` or after it; `captures` has it
    bool search(const Program &pattern, const char *text, const char *textEnd, size_t position)
    {
        program = &pattern;
        begin = text;
        end = textEnd;
        // (a search after another of the same pattern - every match of a replace - has the room already: it is
        // cleared where it stands)
        const auto groups = static_cast<size_t>(pattern.groups) + 1;
        if (captures.size() == groups && starts.size() == groups && counts.size() == pattern.counters)
        {
            for (size_t group = 0; group < groups; group++)
            {
                captures[group] = {nullptr, nullptr};
                starts[group] = nullptr;
            }

            for (size_t counter = 0; counter < pattern.counters; counter++)
            {
                counts[counter] = 0;
                turns[counter] = nullptr;
            }
        }
        else
        {
            captures.assign(groups, {nullptr, nullptr});
            starts.assign(groups, nullptr);
            counts.assign(pattern.counters, 0);
            turns.assign(pattern.counters, nullptr);
        }

        auto found = false;
        for (auto start = begin + position;;)
        {
            if (pattern.filtered && pattern.startOnly)
            {
                // `^...`: here or nowhere - the text is not looked through for the first byte of a match that can
                // only start where the search does
                if (start == end || !pattern.first[static_cast<unsigned char>(*start)])
                    break;
            }
            else if (pattern.filtered)
            {
                if (pattern.single >= 0)
                {
                    start = static_cast<const char *>(std::memchr(start, pattern.single, static_cast<size_t>(end - start)));
                    if (!start)
                        break;
                }
                else
                {
                    while (start != end && !pattern.first[static_cast<unsigned char>(*start)])
                        start++;
                    if (start == end)
                        break;
                }
            }

            if (!stack.empty())
                stack.clear();
            if (run(0, start, 0))
            {
                captures[0] = {start, finish};
                found = true;
                break;
            }

            if (pattern.startOnly || start >= end)
                break;
            read_forward(start, end);
        }

        // (a long match's stack is not kept for the short ones after it)
        if (stack.capacity() > 65536)
            std::vector<Frame>().swap(stack);
        return found;
    }
};

} // namespace regex_engine

#endif // TSLANG_REGEX_ENGINE_H
