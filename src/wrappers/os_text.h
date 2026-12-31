#ifndef TSLANG_WRAPPERS_OS_TEXT_H
#define TSLANG_WRAPPERS_OS_TEXT_H

// What os.cpp, file.cpp and process.cpp share: UTF-8 to and from the platform's own strings, and the words of an error.

#include <cstddef>
#include <string>
#include <system_error>

#ifdef _WIN32
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>

inline std::wstring widen(const char *s)
{
    if (s == nullptr || *s == 0)
    {
        return std::wstring();
    }

    auto size = MultiByteToWideChar(CP_UTF8, 0, s, -1, nullptr, 0);
    if (size <= 0)
    {
        return std::wstring();
    }

    std::wstring wide(static_cast<std::size_t>(size), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s, -1, &wide[0], size);
    wide.resize(static_cast<std::size_t>(size - 1));
    return wide;
}

inline std::string narrow(const wchar_t *s, int length = -1)
{
    if (s == nullptr || length == 0 || (length < 0 && *s == 0))
    {
        return std::string();
    }

    auto size = WideCharToMultiByte(CP_UTF8, 0, s, length, nullptr, 0, nullptr, nullptr);
    if (size <= 0)
    {
        return std::string();
    }

    std::string text(static_cast<std::size_t>(size), '\0');
    WideCharToMultiByte(CP_UTF8, 0, s, length, &text[0], size, nullptr, nullptr);
    if (length < 0)
    {
        // the terminating 0 is counted when the length is not given
        text.resize(static_cast<std::size_t>(size - 1));
    }

    return text;
}
#endif

// errors, the way Node words them: "ENOENT: no such file or directory, open 'x.txt'"
inline const char *error_name(const std::error_condition &condition)
{
    if (condition.category() != std::generic_category())
    {
        return "EIO";
    }

    switch (static_cast<std::errc>(condition.value()))
    {
    case std::errc::no_such_file_or_directory:
        return "ENOENT";
    case std::errc::file_exists:
        return "EEXIST";
    case std::errc::permission_denied:
        return "EACCES";
    case std::errc::broken_pipe:
        return "EPIPE";
    case std::errc::timed_out:
        return "ETIMEDOUT";
    case std::errc::operation_not_permitted:
        return "EPERM";
    case std::errc::not_a_directory:
        return "ENOTDIR";
    case std::errc::is_a_directory:
        return "EISDIR";
    case std::errc::directory_not_empty:
        return "ENOTEMPTY";
    case std::errc::device_or_resource_busy:
        return "EBUSY";
    case std::errc::invalid_argument:
        return "EINVAL";
    case std::errc::filename_too_long:
        return "ENAMETOOLONG";
    case std::errc::cross_device_link:
        return "EXDEV";
    case std::errc::file_too_large:
        return "EFBIG";
    case std::errc::no_space_on_device:
        return "ENOSPC";
    case std::errc::read_only_file_system:
        return "EROFS";
    case std::errc::too_many_files_open:
        return "EMFILE";
    case std::errc::argument_list_too_long:
        return "E2BIG";
    case std::errc::executable_format_error:
        return "ENOEXEC";
    case std::errc::function_not_supported:
        return "ENOSYS";
    case std::errc::not_enough_memory:
        return "ENOMEM";
    case std::errc::resource_unavailable_try_again:
        return "EAGAIN";
    case std::errc::bad_file_descriptor:
        return "EBADF";
    case std::errc::invalid_seek:
        return "ESPIPE";
    case std::errc::no_child_process:
        return "ECHILD";
    default:
        return "EIO";
    }
}

inline std::string error_message(const std::error_code &ec, const char *op, const char *path, const char *dest = nullptr)
{
    auto condition = ec.default_error_condition();
    std::string message = error_name(condition);
    message += ": ";
    message += condition.message();
    message += ", ";
    message += op;
    if (path != nullptr)
    {
        message += " '";
        message += path;
        message += "'";
    }

    if (dest != nullptr)
    {
        message += " -> '";
        message += dest;
        message += "'";
    }

    return message;
}

#endif
