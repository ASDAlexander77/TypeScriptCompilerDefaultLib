#include <iostream>
#include <cstring>
#include <regex>
#include <vector>
#include <algorithm>
#include <string>

#include "tslang_export.h"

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

static std::regex make_regex(const char *expr, const char *flags)
{
    std::vector<std::string> names;
    return std::regex(without_group_names(expr, names), get_flags(flags));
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
