#include <iostream>
#include <cstring>
#include <regex>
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
    return static_cast<size_t>(cm->position(subIndex));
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

// what the text before `position` adds to the flags: there is a character before the start of the search, which `^` and
// `\b` look at (TypeScriptCompiler#1643)
static std::regex_constants::match_flag_type get_match_flags_at(const char *flags, size_t position)
{
    auto matchFlags = get_match_flags(flags);
    return position > 0 ? matchFlags | std::regex_constants::match_prev_avail : matchFlags;
}

// the search starts at `position` of `s`; the result is counted from there
extern "C" TSLANG_EXPORT int regexp_test(const char *expr, const char *flags, const char *s, size_t position)
{
    try
    {
        std::cmatch cm;
        if (std::regex_search(s + position, cm, std::regex(expr, get_flags(flags)), get_match_flags_at(flags, position)))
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

        if (std::regex_search(s + position, *cm, std::regex(expr, get_flags(flags)), get_match_flags_at(flags, position)))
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
        auto result = std::regex_replace(text, std::regex(expr, get_flags(flags)), replacement, get_match_flags(flags));
        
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
