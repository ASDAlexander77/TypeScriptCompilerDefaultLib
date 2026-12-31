// process and fs (src/generics/lib.generics.ts): the command line, the environment, the working
// directory and the file system, synchronously.
//
// The same shape as stdio_read_line and http_response_*: a call leaves its text - a file's bytes,
// an argument, a directory entry, or the message of the error it ran into - in a per-thread buffer
// and gives its length (-1 for an error); tslang_os_result_copy_to then copies it into a buffer the
// program owns. Lengths are an int, as Stdio's are: a file of 2 GB or more is an EFBIG error.
//
// Paths and every other string cross as UTF-8. On Windows they are turned into UTF-16 and the wide
// API is used throughout, so a name outside the ANSI code page works.

#ifdef _WIN32
// rand_s
#define _CRT_RAND_S
#endif

#include <algorithm>
#include <cerrno>
#include <climits>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cwchar>
#include <filesystem>
#include <mutex>
#include <string>
#include <system_error>
#include <vector>

#include <sys/stat.h>
#include <sys/types.h>

#ifdef _WIN32
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <share.h>
#pragma comment(lib, "shell32.lib")
#else
#include <pwd.h>
#include <unistd.h>
extern char **environ;
#endif

#include "os_text.h"
#include "tslang_export.h"

namespace fs = std::filesystem;

static thread_local std::string result;
// readdirSync's names and env()'s entries, taken in one go and handed out one by one
static thread_local std::vector<std::string> entries;

static int set_result(const std::string &text)
{
    result = text;
    return static_cast<int>(result.size());
}

// ---- paths ----

#ifdef _WIN32
static fs::path to_path(const char *s)
{
    return fs::path(widen(s));
}

static std::string from_path(const fs::path &p)
{
    auto wide = p.wstring();
    return narrow(wide.c_str(), static_cast<int>(wide.size()));
}
#else
static fs::path to_path(const char *s)
{
    return fs::path(s == nullptr ? "" : s);
}

static std::string from_path(const fs::path &p)
{
    return p.string();
}
#endif

// ---- errors ----

static int fail(const std::error_code &ec, const char *op, const char *path, const char *dest = nullptr)
{
    set_result(error_message(ec, op, path, dest));
    return -1;
}

static int fail_errno(int error, const char *op, const char *path)
{
    return fail(std::error_code(error, std::generic_category()), op, path);
}

static int fail_errc(std::errc error, const char *op, const char *path)
{
    return fail(std::make_error_code(error), op, path);
}

// ---- the result buffer ----

extern "C" TSLANG_EXPORT int tslang_os_result_length()
{
    return static_cast<int>(result.size());
}

extern "C" TSLANG_EXPORT void tslang_os_result_copy_to(char *buffer, int count)
{
    if (buffer == nullptr || count <= 0)
    {
        return;
    }

    auto size = result.size() < static_cast<std::size_t>(count) ? result.size() : static_cast<std::size_t>(count);
    result.copy(buffer, size);
}

// ---- process ----

// What tslang gives a program its JIT runs, the same as `main`'s: the script, then the script's own
// arguments, UTF-8. Found in tslang by name (TypeScriptCompiler's jit.cpp), so a compiled program has
// none, and neither has an older tslang: the process's command line is taken then.
#ifndef _WIN32
extern "C" __attribute__((weak)) int __tslang_program_arguments(const char *const **argv);
#endif

static int jit_arguments(const char *const **argv)
{
#ifdef _WIN32
    using ProgramArguments = int (*)(const char *const **);
    auto given = reinterpret_cast<ProgramArguments>(
        GetProcAddress(GetModuleHandleW(nullptr), "__tslang_program_arguments"));
    return given ? given(argv) : 0;
#else
    return __tslang_program_arguments ? __tslang_program_arguments(argv) : 0;
#endif
}

// The command line as the operating system gave it to the process, or the JIT's (above). Taken once:
// it does not change.
static std::vector<std::string> arguments;
static std::once_flag argumentsTaken;

static void take_arguments()
{
    const char *const *given = nullptr;
    auto givenCount = jit_arguments(&given);
    if (givenCount > 0)
    {
        arguments.assign(given, given + givenCount);
        return;
    }

#ifdef _WIN32
    int count = 0;
    auto argv = CommandLineToArgvW(GetCommandLineW(), &count);
    if (argv != nullptr)
    {
        for (int i = 0; i < count; i++)
        {
            arguments.push_back(narrow(argv[i]));
        }

        LocalFree(argv);
    }
#else
    // /proc/self/cmdline: the arguments, each ended by a 0 (Linux and Android)
    auto file = std::fopen("/proc/self/cmdline", "rb");
    if (file == nullptr)
    {
        return;
    }

    std::string all;
    char chunk[4096];
    std::size_t read;
    while ((read = std::fread(chunk, 1, sizeof(chunk), file)) > 0)
    {
        all.append(chunk, read);
    }

    std::fclose(file);

    std::size_t start = 0;
    while (start < all.size())
    {
        auto end = all.find('\0', start);
        if (end == std::string::npos)
        {
            end = all.size();
        }

        arguments.push_back(all.substr(start, end - start));
        start = end + 1;
    }
#endif
}

extern "C" TSLANG_EXPORT int tslang_process_argc()
{
    std::call_once(argumentsTaken, take_arguments);
    return static_cast<int>(arguments.size());
}

// argument `i`'s length, or -1 past the last one
extern "C" TSLANG_EXPORT int tslang_process_argv(int i)
{
    std::call_once(argumentsTaken, take_arguments);
    if (i < 0 || static_cast<std::size_t>(i) >= arguments.size())
    {
        return -1;
    }

    return set_result(arguments[static_cast<std::size_t>(i)]);
}

// The variable's length, or -1 when it is not set. On Windows the process environment is read and
// written through the Win32 API, not the C runtime's copy of it: under the JIT this library has a
// C runtime of its own, whose copy the program's would not see.
extern "C" TSLANG_EXPORT int tslang_process_getenv(const char *name)
{
    if (name == nullptr || *name == 0)
    {
        return -1;
    }

#ifdef _WIN32
    auto wideName = widen(name);
    auto size = GetEnvironmentVariableW(wideName.c_str(), nullptr, 0);
    if (size == 0)
    {
        // not set, or set to "" - which the second call tells apart
        SetLastError(ERROR_SUCCESS);
        wchar_t empty[1];
        GetEnvironmentVariableW(wideName.c_str(), empty, 1);
        if (GetLastError() == ERROR_ENVVAR_NOT_FOUND)
        {
            return -1;
        }

        return set_result(std::string());
    }

    std::wstring value(size, L'\0');
    auto length = GetEnvironmentVariableW(wideName.c_str(), &value[0], size);
    return set_result(narrow(value.c_str(), static_cast<int>(length)));
#else
    auto value = std::getenv(name);
    if (value == nullptr)
    {
        return -1;
    }

    return set_result(value);
#endif
}

static bool valid_name(const char *name)
{
    return name != nullptr && *name != 0 && std::strchr(name, '=') == nullptr;
}

extern "C" TSLANG_EXPORT int tslang_process_setenv(const char *name, const char *value)
{
    if (!valid_name(name))
    {
        return fail_errc(std::errc::invalid_argument, "setenv", name);
    }

#ifdef _WIN32
    auto wideName = widen(name);
    auto wideValue = widen(value);
    if (!SetEnvironmentVariableW(wideName.c_str(), wideValue.c_str()))
    {
        return fail(std::error_code(static_cast<int>(GetLastError()), std::system_category()), "setenv", name);
    }

    // the C runtime's copy as well, for getenv in C code linked with the program
    _wputenv_s(wideName.c_str(), wideValue.c_str());
#else
    if (setenv(name, value == nullptr ? "" : value, 1) != 0)
    {
        return fail_errno(errno, "setenv", name);
    }
#endif

    return 0;
}

extern "C" TSLANG_EXPORT int tslang_process_unsetenv(const char *name)
{
    if (!valid_name(name))
    {
        return fail_errc(std::errc::invalid_argument, "unsetenv", name);
    }

#ifdef _WIN32
    auto wideName = widen(name);
    // a variable that is not set is not an error, as with unsetenv
    if (!SetEnvironmentVariableW(wideName.c_str(), nullptr) && GetLastError() != ERROR_ENVVAR_NOT_FOUND)
    {
        return fail(std::error_code(static_cast<int>(GetLastError()), std::system_category()), "unsetenv", name);
    }

    // "" removes it from the C runtime's copy
    _wputenv_s(wideName.c_str(), L"");
#else
    if (unsetenv(name) != 0)
    {
        return fail_errno(errno, "unsetenv", name);
    }
#endif

    return 0;
}

// How many variables are set: each is then tslang_process_env_entry(i), "NAME=value".
extern "C" TSLANG_EXPORT int tslang_process_env_count()
{
    entries.clear();

#ifdef _WIN32
    auto block = GetEnvironmentStringsW();
    if (block != nullptr)
    {
        for (auto entry = block; *entry != 0; entry += wcslen(entry) + 1)
        {
            // "=C:=C:\\dir": the working directory of each drive, which cmd.exe keeps; not a variable
            if (*entry != L'=')
            {
                entries.push_back(narrow(entry));
            }
        }

        FreeEnvironmentStringsW(block);
    }
#else
    if (environ != nullptr)
    {
        for (auto entry = environ; *entry != nullptr; entry++)
        {
            entries.push_back(*entry);
        }
    }
#endif

    return static_cast<int>(entries.size());
}

// entry `i` of the last tslang_process_env_count or tslang_fs_read_dir, its length; -1 past the last
extern "C" TSLANG_EXPORT int tslang_os_entry(int i)
{
    if (i < 0 || static_cast<std::size_t>(i) >= entries.size())
    {
        return -1;
    }

    return set_result(entries[static_cast<std::size_t>(i)]);
}

extern "C" TSLANG_EXPORT int tslang_process_cwd()
{
    std::error_code ec;
    auto path = fs::current_path(ec);
    if (ec)
    {
        return fail(ec, "uv_cwd", nullptr);
    }

    return set_result(from_path(path));
}

extern "C" TSLANG_EXPORT int tslang_process_chdir(const char *path)
{
    std::error_code ec;
    fs::current_path(to_path(path), ec);
    if (ec)
    {
        return fail(ec, "chdir", path);
    }

    return 0;
}

extern "C" TSLANG_EXPORT int tslang_process_pid()
{
#ifdef _WIN32
    return static_cast<int>(GetCurrentProcessId());
#else
    return static_cast<int>(getpid());
#endif
}

// what Node's process.platform says
extern "C" TSLANG_EXPORT int tslang_process_platform()
{
#if defined(_WIN32)
    return set_result("win32");
#elif defined(__ANDROID__)
    return set_result("android");
#elif defined(__APPLE__)
    return set_result("darwin");
#elif defined(__linux__)
    return set_result("linux");
#else
    return set_result("unknown");
#endif
}

// ---- os ----

// the user's directory as the system knows it, for when no variable tells it
extern "C" TSLANG_EXPORT int tslang_os_homedir()
{
#if defined(_WIN32)
    wchar_t path[MAX_PATH];
    auto status = SHGetFolderPathW(nullptr, CSIDL_PROFILE, nullptr, SHGFP_TYPE_CURRENT, path);
    if (status != S_OK)
    {
        return fail_errc(std::errc::no_such_file_or_directory, "uv_os_homedir", nullptr);
    }

    return set_result(narrow(path));
#elif defined(__EMSCRIPTEN__) || defined(__wasm__)
    return set_result("/");
#else
    passwd entry;
    passwd *found = nullptr;
    std::vector<char> buffer(1024);
    int error;
    while ((error = getpwuid_r(getuid(), &entry, buffer.data(), buffer.size(), &found)) == ERANGE)
    {
        buffer.resize(buffer.size() * 2);
    }

    if (found == nullptr || found->pw_dir == nullptr)
    {
        return fail_errno(error != 0 ? error : ENOENT, "uv_os_homedir", nullptr);
    }

    return set_result(found->pw_dir);
#endif
}

extern "C" TSLANG_EXPORT int tslang_os_hostname()
{
#ifdef _WIN32
    wchar_t name[256];
    DWORD size = 256;
    if (!GetComputerNameExW(ComputerNameDnsHostname, name, &size))
    {
        return fail(std::error_code(static_cast<int>(GetLastError()), std::system_category()), "uv_os_gethostname", nullptr);
    }

    return set_result(narrow(name, static_cast<int>(size)));
#else
    char name[256];
    if (gethostname(name, sizeof(name)) != 0)
    {
        return fail_errno(errno, "uv_os_gethostname", nullptr);
    }

    // a name that was cut may have no end
    name[sizeof(name) - 1] = 0;
    return set_result(name);
#endif
}

// Every stream flushed first, console.log's and Stdio's among them.
extern "C" TSLANG_EXPORT void tslang_process_exit(int code)
{
    std::fflush(nullptr);
    std::exit(code);
}

// ---- fs ----

static std::FILE *open_file(const char *path, const char *mode)
{
#ifdef _WIN32
    // a file that is open elsewhere too, by an fs.File or another program, as on Linux; _wfopen_s refuses it
    return _wfsopen(widen(path).c_str(), widen(mode).c_str(), _SH_DENYNO);
#else
    return std::fopen(path, mode);
#endif
}

// the whole file into the result: its length, or -1
extern "C" TSLANG_EXPORT int tslang_fs_read_file(const char *path)
{
    auto file = open_file(path, "rb");
    if (file == nullptr)
    {
        return fail_errno(errno, "open", path);
    }

    std::string bytes;
    char chunk[65536];
    for (;;)
    {
        auto read = std::fread(chunk, 1, sizeof(chunk), file);
        if (read > 0)
        {
            if (bytes.size() + read > static_cast<std::size_t>(INT_MAX))
            {
                std::fclose(file);
                return fail_errc(std::errc::file_too_large, "read", path);
            }

            bytes.append(chunk, read);
        }

        if (read < sizeof(chunk))
        {
            break;
        }
    }

    // a directory opens on Linux, and its read then fails with EISDIR
    auto failed = std::ferror(file) != 0;
    auto error = errno;
    std::fclose(file);
    if (failed)
    {
        return fail_errno(error != 0 ? error : EIO, "read", path);
    }

    result.swap(bytes);
    return static_cast<int>(result.size());
}

// `count` bytes to the file, which it creates, or empties first unless `append`
extern "C" TSLANG_EXPORT int tslang_fs_write_file(const char *path, const char *bytes, int count, int append)
{
    auto file = open_file(path, append ? "ab" : "wb");
    if (file == nullptr)
    {
        return fail_errno(errno, "open", path);
    }

    if (bytes != nullptr && count > 0 && std::fwrite(bytes, 1, static_cast<std::size_t>(count), file) != static_cast<std::size_t>(count))
    {
        auto error = errno;
        std::fclose(file);
        return fail_errno(error != 0 ? error : EIO, "write", path);
    }

    if (std::fclose(file) != 0)
    {
        return fail_errno(errno, "close", path);
    }

    return 0;
}

// 1 a file, 2 a directory, 3 something else (a device, a pipe); -1 an error, ENOENT when there is
// nothing there. Symbolic links are followed. The modification time is in milliseconds since 1970.
extern "C" TSLANG_EXPORT int tslang_fs_stat(const char *path, double *size, double *mtimeMs)
{
    int mode;
#ifdef _WIN32
    struct _stat64 info;
    if (_wstat64(widen(path).c_str(), &info) != 0)
    {
        return fail_errno(errno, "stat", path);
    }

    mode = info.st_mode;
    *size = static_cast<double>(info.st_size);
    *mtimeMs = static_cast<double>(info.st_mtime) * 1000.0;
#else
    struct stat info;
    if (stat(path, &info) != 0)
    {
        return fail_errno(errno, "stat", path);
    }

    mode = info.st_mode;
    *size = static_cast<double>(info.st_size);
    *mtimeMs = static_cast<double>(info.st_mtim.tv_sec) * 1000.0 + static_cast<double>(info.st_mtim.tv_nsec / 1000000);
#endif

#ifdef _WIN32
    const int typeMask = _S_IFMT, regular = _S_IFREG, directory = _S_IFDIR;
#else
    const int typeMask = S_IFMT, regular = S_IFREG, directory = S_IFDIR;
#endif

    if ((mode & typeMask) == regular)
    {
        return 1;
    }

    if ((mode & typeMask) == directory)
    {
        return 2;
    }

    return 3;
}

// The names in the directory, sorted (the operating system gives them in no set order): how many,
// each then tslang_os_entry(i). Not "." or "..".
extern "C" TSLANG_EXPORT int tslang_fs_read_dir(const char *path)
{
    entries.clear();

    std::error_code ec;
    fs::directory_iterator it(to_path(path), ec);
    if (ec)
    {
        // Windows says ERROR_DIRECTORY for a file, which MSVC maps to EINVAL; Node says ENOTDIR
        std::error_code statError;
        auto status = fs::status(to_path(path), statError);
        if (!statError && fs::exists(status) && !fs::is_directory(status))
        {
            return fail_errc(std::errc::not_a_directory, "scandir", path);
        }

        return fail(ec, "scandir", path);
    }

    for (; it != fs::directory_iterator(); it.increment(ec))
    {
        entries.push_back(from_path(it->path().filename()));
    }

    if (ec)
    {
        entries.clear();
        return fail(ec, "scandir", path);
    }

    std::sort(entries.begin(), entries.end());
    return static_cast<int>(entries.size());
}

// Not `recursive`: the parent must be there and the directory must not. `recursive`: every missing
// parent too, and a directory already there is no error.
extern "C" TSLANG_EXPORT int tslang_fs_mkdir(const char *path, int recursive)
{
    auto p = to_path(path);
    std::error_code ec;
    if (recursive)
    {
        fs::create_directories(p, ec);
        if (ec)
        {
            return fail(ec, "mkdir", path);
        }

        return 0;
    }

    // create_directory gives false, with no error, for a directory that is already there
    if (!fs::create_directory(p, ec))
    {
        return ec ? fail(ec, "mkdir", path) : fail_errc(std::errc::file_exists, "mkdir", path);
    }

    return 0;
}

// Makes a directory that was not there: `prefix` and six random letters, which is then the result.
extern "C" TSLANG_EXPORT int tslang_fs_mkdtemp(const char *prefix)
{
    std::string pattern = std::string(prefix == nullptr ? "" : prefix) + "XXXXXX";
#ifdef _WIN32
    static const wchar_t letters[] = L"abcdefghijklmnopqrstuvwxyz0123456789";
    auto path = widen(pattern.c_str());
    // the name may be taken, though hardly this often
    for (int i = 0; i < 100; i++)
    {
        for (std::size_t at = path.size() - 6; at < path.size(); at++)
        {
            unsigned int number = 0;
            rand_s(&number);
            path[at] = letters[number % 36];
        }

        if (CreateDirectoryW(path.c_str(), nullptr))
        {
            return set_result(narrow(path.c_str()));
        }

        auto error = GetLastError();
        if (error != ERROR_ALREADY_EXISTS)
        {
            // for a directory in it that is not there, too
            return fail(std::error_code(static_cast<int>(error), std::system_category()), "mkdtemp", pattern.c_str());
        }
    }

    return fail_errc(std::errc::file_exists, "mkdtemp", pattern.c_str());
#else
    auto path = pattern;
    if (mkdtemp(&path[0]) == nullptr)
    {
        return fail_errno(errno, "mkdtemp", pattern.c_str());
    }

    return set_result(path);
#endif
}

// Node's rmSync: a file, or with `recursive` a directory and all it holds; with `force` nothing
// there is not an error.
extern "C" TSLANG_EXPORT int tslang_fs_remove(const char *path, int recursive, int force)
{
    auto p = to_path(path);
    std::error_code ec;
    auto status = fs::symlink_status(p, ec);
    if (ec || !fs::exists(status))
    {
        if (force && (!ec || ec == std::errc::no_such_file_or_directory))
        {
            return 0;
        }

        return ec ? fail(ec, "rm", path) : fail_errc(std::errc::no_such_file_or_directory, "rm", path);
    }

    if (fs::is_directory(status))
    {
        if (!recursive)
        {
            return fail_errc(std::errc::is_a_directory, "rm", path);
        }

        fs::remove_all(p, ec);
    }
    else
    {
        fs::remove(p, ec);
    }

    if (ec)
    {
        return fail(ec, "rm", path);
    }

    return 0;
}

// Node's rmdirSync: an empty directory
extern "C" TSLANG_EXPORT int tslang_fs_rmdir(const char *path)
{
    auto p = to_path(path);
    std::error_code ec;
    auto status = fs::symlink_status(p, ec);
    if (ec)
    {
        return fail(ec, "rmdir", path);
    }

    if (!fs::exists(status))
    {
        return fail_errc(std::errc::no_such_file_or_directory, "rmdir", path);
    }

    if (!fs::is_directory(status))
    {
        return fail_errc(std::errc::not_a_directory, "rmdir", path);
    }

    fs::remove(p, ec);
    if (ec)
    {
        return fail(ec, "rmdir", path);
    }

    return 0;
}

// A file replaces one already at `to`, as rename(2) does on every platform.
extern "C" TSLANG_EXPORT int tslang_fs_rename(const char *from, const char *to)
{
    std::error_code ec;
    fs::rename(to_path(from), to_path(to), ec);
    if (ec)
    {
        return fail(ec, "rename", from, to);
    }

    return 0;
}

// A copy of the file's bytes, over a file already at `to`, as Node's copyFileSync.
extern "C" TSLANG_EXPORT int tslang_fs_copy_file(const char *from, const char *to)
{
    std::error_code ec;
    fs::copy_file(to_path(from), to_path(to), fs::copy_options::overwrite_existing, ec);
    if (ec)
    {
        return fail(ec, "copyfile", from, to);
    }

    return 0;
}

// ---- an Error's stack ----
//
// `new Error()` captures the return addresses it was made from (tslang_stack_capture), and its `stack`, when read,
// names them (tslang_stack_text): by the program's own runtime, which names frames as the report of an uncaught
// exception does (TypeScriptCompiler's `__tslang_stack_text`: the executable's runtime, or tslang itself for a
// program the JIT runs). A runtime without it - an older compiler's - leaves `module+0xoffset` lines.

#ifdef _WIN32
// the default library's own module: an Error's frames in it (its constructors, the capture) are left out at the
// top when it is a DLL, the JIT's
static HMODULE stackOwnModule()
{
    HMODULE module = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                       reinterpret_cast<LPCWSTR>(&stackOwnModule), &module);
    return module;
}

static HMODULE stackModuleOf(uintptr_t pc)
{
    HMODULE module = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                       reinterpret_cast<LPCWSTR>(pc), &module);
    return module;
}
#else
#include <dlfcn.h>
#ifndef __EMSCRIPTEN__
#include <sys/auxv.h>
#endif
#include <unwind.h>

struct StackCapture
{
    uintptr_t *pcs;
    int max;
    int count;
    int skip;
};

static _Unwind_Reason_Code stackCaptureFrame(_Unwind_Context *context, void *argument)
{
    auto *capture = static_cast<StackCapture *>(argument);
    auto pc = static_cast<uintptr_t>(_Unwind_GetIP(context));
    if (!pc)
    {
        return _URC_END_OF_STACK;
    }

    if (capture->skip > 0)
    {
        capture->skip--;
        return _URC_NO_REASON;
    }

    if (capture->count >= capture->max)
    {
        return _URC_END_OF_STACK;
    }

    capture->pcs[capture->count++] = pc;
    return _URC_NO_REASON;
}

static const void *stackModuleOf(uintptr_t pc)
{
    Dl_info info;
    return dladdr(reinterpret_cast<void *>(pc), &info) ? info.dli_fbase : nullptr;
}

// the library's own module when it is a shared object of its own (the JIT's); null when it is linked into the
// executable, whose frames are the program's too
static const void *stackOwnModule()
{
#ifdef __EMSCRIPTEN__
    // a wasm program is one module
    return nullptr;
#else
    auto *own = stackModuleOf(reinterpret_cast<uintptr_t>(&stackModuleOf));
    auto *program = stackModuleOf(static_cast<uintptr_t>(getauxval(AT_PHDR)));
    return own == program ? nullptr : own;
#endif
}

// the program's runtime's, when it has one: weak, so an executable whose runtime has none still links
extern "C" __attribute__((weak)) int __tslang_stack_text(const uintptr_t *pcs, int count, char *out, int size);
#endif

// The return addresses the caller was called from, outward: at most `max`, into `pcs`; how many
extern "C" TSLANG_EXPORT int tslang_stack_capture(uintptr_t *pcs, int max)
{
    if (pcs == nullptr || max <= 0)
    {
        return 0;
    }

#if defined(_WIN32) && (defined(_M_X64) || defined(_M_ARM64))
    // unwound by the function tables, as the report of an uncaught exception walks: RtlCaptureStackBackTrace stops
    // at code no image holds, the JIT's (which registers its tables). The first pc is this function's own.
    CONTEXT context;
    RtlCaptureContext(&context);
    auto count = 0;
    auto skip = 1;
    while (count < max)
    {
#ifdef _M_X64
        auto pc = context.Rip;
#else
        auto pc = context.Pc;
#endif
        if (!pc)
        {
            break;
        }

        if (skip > 0)
        {
            skip--;
        }
        else
        {
            pcs[count++] = static_cast<uintptr_t>(pc);
        }

        DWORD64 imageBase;
        auto *function = RtlLookupFunctionEntry(pc, &imageBase, nullptr);
        if (function)
        {
            void *handlerData;
            DWORD64 establisherFrame;
            RtlVirtualUnwind(UNW_FLAG_NHANDLER, imageBase, pc, function, &context, &handlerData, &establisherFrame, nullptr);
        }
        else
        {
            // a leaf function: where it returns to is on top of the stack, or in the link register
#ifdef _M_X64
            context.Rip = *reinterpret_cast<DWORD64 *>(context.Rsp);
            context.Rsp += 8;
#else
            context.Pc = context.Lr;
#endif
        }
    }
#elif defined(__EMSCRIPTEN__)
    // wasm's call stack cannot be walked from the program: an Error's stack has no frames
    auto count = 0;
#elif defined(_WIN32)
    // this function's own frame is not one of them
    auto count = static_cast<int>(RtlCaptureStackBackTrace(1, static_cast<DWORD>(max), reinterpret_cast<PVOID *>(pcs), nullptr));
#else
    StackCapture capture{pcs, max, 0, 1};
    _Unwind_Backtrace(stackCaptureFrame, &capture);
    auto count = capture.count;
#endif

#if defined(TSLANG_WRAPPERS_DLL) || !defined(_WIN32)
    // in a DLL or a shared object (the JIT's) the library's own frames - its Error constructors - are the first
    // ones in its module; in an executable the program's are in the same module, and the runtime leaves them out
    // by name
    auto own = stackOwnModule();
    auto first = 0;
    while (first < count && own && stackModuleOf(pcs[first]) == own)
    {
        first++;
    }

    if (first > 0 && first < count)
    {
        memmove(pcs, pcs + first, (count - first) * sizeof(uintptr_t));
        count -= first;
    }
#endif

    return count;
}

#ifdef _WIN32
using StackText = int (*)(const uintptr_t *, int, char *, int);

// the executable's exports have it: tslang's, for a program the JIT runs, or the program's own runtime's
// (an older one has none)
static StackText hostStackText()
{
    return reinterpret_cast<StackText>(GetProcAddress(GetModuleHandleW(nullptr), "__tslang_stack_text"));
}
#endif

// The frames `pcs` (from tslang_stack_capture) as an Error's `stack` says them below its first line,
// `    at f (a.ts:7)` each, into the result buffer (tslang_os_result_copy_to); its length
extern "C" TSLANG_EXPORT int tslang_stack_text(const uintptr_t *pcs, int count)
{
    result.clear();
    if (pcs == nullptr || count <= 0)
    {
        return 0;
    }

    auto said = -1;
    char text[4096];
#ifdef _WIN32
    auto stackText = hostStackText();
    if (stackText)
    {
        said = stackText(pcs, count, text, static_cast<int>(sizeof(text)));
        if (said >= static_cast<int>(sizeof(text)))
        {
            std::vector<char> larger(said + 1);
            said = stackText(pcs, count, larger.data(), static_cast<int>(larger.size()));
            result.assign(larger.data(), said > 0 ? said : 0);
            return static_cast<int>(result.size());
        }
    }
#else
    if (__tslang_stack_text)
    {
        said = __tslang_stack_text(pcs, count, text, static_cast<int>(sizeof(text)));
        if (said >= static_cast<int>(sizeof(text)))
        {
            std::vector<char> larger(said + 1);
            said = __tslang_stack_text(pcs, count, larger.data(), static_cast<int>(larger.size()));
            result.assign(larger.data(), said > 0 ? said : 0);
            return static_cast<int>(result.size());
        }
    }
#endif

    if (said >= 0)
    {
        result.assign(text, said);
        return static_cast<int>(result.size());
    }

    // no runtime to name them: each frame's module and the offset in it, as a symbolizer takes them; 10 at most,
    // as V8's Error.stackTraceLimit (the runtime's stops at main)
    for (auto i = 0; i < count && i < 10; i++)
    {
        char line[600];
        auto pc = pcs[i];
#ifdef _WIN32
        auto module = stackModuleOf(pc);
        char path[MAX_PATH];
        auto length = module ? GetModuleFileNameA(module, path, MAX_PATH) : 0;
        if (length > 0 && length < MAX_PATH)
        {
            auto *name = strrchr(path, '\\');
            snprintf(line, sizeof(line), "    at %s+0x%llx\n", name ? name + 1 : path,
                     static_cast<unsigned long long>(pc - reinterpret_cast<uintptr_t>(module)));
        }
#else
        Dl_info info;
        if (dladdr(reinterpret_cast<void *>(pc), &info) && info.dli_fname)
        {
            auto *name = strrchr(info.dli_fname, '/');
            snprintf(line, sizeof(line), "    at %s+0x%llx\n", name ? name + 1 : info.dli_fname,
                     static_cast<unsigned long long>(pc - reinterpret_cast<uintptr_t>(info.dli_fbase)));
        }
#endif
        else
        {
            snprintf(line, sizeof(line), "    at 0x%llx\n", static_cast<unsigned long long>(pc));
        }

        result += line;
    }

    return static_cast<int>(result.size());
}

#ifdef _WIN32
// A failed assertion in this DLL: its C runtime is its own and does not know that the program is a console one, so it put
// a message box up, for which an unattended run waits (TypeScriptCompiler#2196). With a stderr to write to it goes there.
// Linked into the program itself, the library leaves the program's setting alone.
static int assertions_to_stderr()
{
    HMODULE own = nullptr;
    GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
                       reinterpret_cast<LPCSTR>(&assertions_to_stderr), &own);
    const auto errors = GetStdHandle(STD_ERROR_HANDLE);
    if (own && own != GetModuleHandleA(nullptr) && errors && errors != INVALID_HANDLE_VALUE)
        _set_error_mode(_OUT_TO_STDERR);
    return 0;
}

static const int assertions_set = assertions_to_stderr();
#endif
