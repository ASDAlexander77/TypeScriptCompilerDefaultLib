// child_process.spawnSync and spawn (src/generics/lib.generics.ts): start a program, give it its input, take its output and
// wait for its end, all on the calling thread.
//
// A handle holds one program: tslang_child_add gives it what the program is started with. For spawnSync tslang_child_run
// runs it, and then its output, or the message of the error, is copied out. For spawn tslang_child_start starts it, and
// what waits, for a line or for the end, serves all of its streams meanwhile. See docs/process-fs.md.

#include "os_text.h"

#include <algorithm>
#include <cerrno>
#include <chrono>
#include <climits>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <memory>
#include <string>
#include <system_error>
#include <vector>

#include "stop.h"
#include "tslang_export.h"

// Text of a handle: tslang_child_length and tslang_child_copy_to
enum
{
    CHILD_STDOUT,
    CHILD_STDERR,
    CHILD_SIGNAL,
    CHILD_ERROR,
    CHILD_TEXTS
};

// What tslang_child_add adds
enum
{
    ADD_ARGUMENT,
    // "NAME=value"; from the first on, or from ADD_ENVIRONMENT, the program has these variables only
    ADD_VARIABLE,
    ADD_DIRECTORY,
    ADD_ENVIRONMENT
};

// Where a stream of the program goes: tslang_child_start
enum
{
    TO_PIPE,
    TO_INHERIT,
    // stderr only: where stdout goes
    TO_STDOUT
};

// What Child::serve waits for
enum
{
    UNTIL_STDOUT_LINE,
    UNTIL_STDERR_LINE,
    UNTIL_STDOUT_SOME,
    UNTIL_STDERR_SOME,
    // the program takes all of `input`, or no more of it
    UNTIL_WRITTEN,
    UNTIL_ENDED,
    // it has ended, and nobody has its output
    UNTIL_ALL
};

using Clock = std::chrono::steady_clock;

// a time by which something is over, or none
struct Deadline
{
    bool limited = false;
    Clock::time_point at;

    Deadline() = default;
    explicit Deadline(int milliseconds) : limited(true), at(Clock::now() + std::chrono::milliseconds(milliseconds))
    {
    }

    // until then, rounded up; -1 for ever
    int left() const
    {
        if (!limited)
            return -1;

        auto ms = std::chrono::duration_cast<std::chrono::milliseconds>(at - Clock::now()).count();
        return ms < 0 ? 0 : static_cast<int>(std::min<long long>(ms + 1, INT_MAX));
    }

    bool late() const
    {
        return limited && Clock::now() >= at;
    }
};

// the shorter of two times to wait, where -1 is for ever
static int sooner(int a, int b)
{
    return a < 0 ? b : b < 0 ? a : std::min(a, b);
}

// how long a program that spawnSync runs has after a stop, in milliseconds
static const int TO_END = 2000;

struct Child
{
    std::string command;
    std::vector<std::string> args;
    std::vector<std::string> variables;
    bool ownEnvironment = false;
    std::string directory;

    // spawnSync was stopped: what it runs has a last while
    bool ending = false;
    const char *input = nullptr;
    size_t inputLength = 0;
    // stdin stays open once `input` is written, for more
    bool keepsInput = false;
    // TO_PIPE or TO_INHERIT, and for stderr TO_STDOUT
    int toStdin = TO_PIPE;
    int toStdout = TO_PIPE;
    int toStderr = TO_PIPE;
    // for the whole run
    Deadline deadline;

    int pid = 0;
    bool ended = false;
    // by tslang_child_kill, or for its time
    bool killed = false;
    int status = -1;
    bool timedOut = false;
    std::string texts[CHILD_TEXTS];
    // of stdout and stderr, what spawn's reads have taken; and how far a line's end was looked for
    size_t taken[2] = {0, 0};
    size_t searched[2] = {0, 0};

    // the system's side: its streams and the process
    struct System;
    std::unique_ptr<System> system;

    Child();
    ~Child();

    int fail(const std::error_code &ec, const char *op, const std::string &what)
    {
        texts[CHILD_ERROR] = error_message(ec, op, what.c_str());
        return -1;
    }

    int fail(std::errc error, const char *op, const std::string &what)
    {
        return fail(std::make_error_code(error), op, what);
    }

    size_t unread(int which) const
    {
        return texts[which].size() - taken[which];
    }

    // an array's length is an int, and stdout() needs one byte more
    bool tooMuch() const
    {
        return unread(CHILD_STDOUT) > INT_MAX - 1 || unread(CHILD_STDERR) > INT_MAX - 1;
    }

    // whether the next line of stdout or stderr is there, as far as its end
    bool line(int which)
    {
        auto end = texts[which].find('\n', std::max(searched[which], taken[which]));
        searched[which] = end == std::string::npos ? texts[which].size() : end;
        return end != std::string::npos;
    }

    // `count` bytes of it are no longer wanted
    void take(int which, size_t count)
    {
        taken[which] += count;
        auto &text = texts[which];
        if (taken[which] < text.size() && (taken[which] < 65536 || taken[which] < text.size() / 2))
            return;

        text.erase(0, taken[which]);
        searched[which] -= std::min(searched[which], taken[which]);
        taken[which] = 0;
    }

    bool done(int until)
    {
        switch (until)
        {
        case UNTIL_STDOUT_LINE:
        case UNTIL_STDERR_LINE:
            return line(until) || !open(until);
        case UNTIL_STDOUT_SOME:
        case UNTIL_STDERR_SOME:
            return unread(until - UNTIL_STDOUT_SOME) > 0 || !open(until - UNTIL_STDOUT_SOME);
        case UNTIL_WRITTEN:
            return !writing();
        case UNTIL_ENDED:
            return ended;
        default:
            return ended && !open(CHILD_STDOUT) && !open(CHILD_STDERR);
        }
    }

    // 0, or -1 when the program was not started: the message is then in texts
    int start();
    // Serves the streams until that is so, which is 1; 0 when `limit` or a stop comes first, and -1 for an error. For an error, and
    // when the time of the whole run is up, which is 1 with timedOut, the program is killed.
    int serve(int until, const Deadline &limit);
    // Kills it when it runs, and closes the streams, with `last` once what they hold is read. Whether that cut anything
    // off: the program, or a stream that has not ended.
    bool terminate(bool last);
    // whether there may be more of stdout or stderr
    bool open(int which) const;
    bool accepts() const;
    // whether a part of `input` is still to be written, and may be
    bool writing() const;
    void close_input();
    bool kill(const std::string &signal, bool &known);
    // a signal that came to this process only
    void pass_stop_on();

    int run()
    {
        if (start() != 0)
            return -1;

        auto result = serve(UNTIL_ALL, Deadline());
        if (result == 0)
        {
            // A stop. Ctrl+C went to the program as well, and it may have to clean up.
            pass_stop_on();
            ending = true;
            result = serve(UNTIL_ALL, Deadline(TO_END));
        }

        if (result < 0)
            return -1;
        terminate(false);
        if (timedOut)
            status = -1;
        return 0;
    }

    // the loop's checks, the same on each system: 2 to go on
    int check(int until, const Deadline &limit)
    {
        if (deadline.late())
        {
            // not for a program that has ended in time, and is only asked about now
            timedOut = terminate(true) || timedOut;
            return 1;
        }

        if (tooMuch())
        {
            terminate(false);
            return fail(std::errc::file_too_large, "spawn", command);
        }

        if (done(until))
            return 1;
        return limit.late() || (!ending && stop_pending()) ? 0 : 2;
    }
};

static const size_t CHUNK = 65536;
// How much is still taken of a stream once the time is up: what a pipe may hold. Not until it is empty, as a program
// left behind may go on writing.
static const size_t LAST_CHUNKS = 16;

// The variable's value in `variables`, the last of them, or nullptr
static const char *find_variable(const std::vector<std::string> &variables, const char *name)
{
    auto length = strlen(name);
    for (auto it = variables.rbegin(); it != variables.rend(); ++it)
    {
#ifdef _WIN32
        bool same = _strnicmp(it->c_str(), name, length) == 0;
#else
        bool same = it->compare(0, length, name) == 0;
#endif
        if (same && it->size() > length && (*it)[length] == '=')
            return it->c_str() + length + 1;
    }

    return nullptr;
}

#if defined(_WIN32)

struct Handle
{
    HANDLE h = nullptr;

    Handle() = default;
    explicit Handle(HANDLE handle) : h(handle == INVALID_HANDLE_VALUE ? nullptr : handle)
    {
    }
    Handle(const Handle &) = delete;
    Handle &operator=(const Handle &) = delete;
    ~Handle()
    {
        close();
    }

    void close()
    {
        if (h != nullptr)
            CloseHandle(h);
        h = nullptr;
    }

    void reset(HANDLE handle)
    {
        close();
        h = handle == INVALID_HANDLE_VALUE ? nullptr : handle;
    }
};

static std::error_code last_error()
{
    auto error = GetLastError();
    if (error == ERROR_BAD_EXE_FORMAT)
        return std::make_error_code(std::errc::executable_format_error);
    return std::error_code(static_cast<int>(error), std::system_category());
}

// One stream of the program. This process's end is overlapped, so that one thread serves all three; an anonymous
// pipe cannot be.
struct Stream
{
    Handle ours;
    Handle theirs;
    Handle event;
    OVERLAPPED overlapped = {};
    bool pending = false;
    std::vector<char> buffer;
    // where a read goes; nullptr for stdin
    std::string *text = nullptr;

    ~Stream()
    {
        finish();
    }

    // nothing is under way in `buffer` or `overlapped` after this; what a read had taken is kept
    void finish()
    {
        if (pending)
        {
            CancelIoEx(ours.h, &overlapped);
            DWORD count = 0;
            if (GetOverlappedResult(ours.h, &overlapped, &count, TRUE) && text != nullptr)
                text->append(buffer.data(), count);
            pending = false;
        }

        ours.close();
    }

    bool open(bool input, std::string *output)
    {
        text = output;
        static volatile LONG counter = 0;
        LARGE_INTEGER ticks;
        QueryPerformanceCounter(&ticks);
        wchar_t name[128];
        swprintf(name, 128, L"\\\\.\\pipe\\tslang-child-%lu-%ld-%lld", GetCurrentProcessId(),
                 InterlockedIncrement(&counter), ticks.QuadPart);

        // the only instance, and of this computer only: the program's end below is the one that connects
        ours.reset(CreateNamedPipeW(name,
                                    (input ? PIPE_ACCESS_OUTBOUND : PIPE_ACCESS_INBOUND) | FILE_FLAG_OVERLAPPED |
                                        FILE_FLAG_FIRST_PIPE_INSTANCE,
                                    PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS, 1, CHUNK,
                                    CHUNK, 0, nullptr));
        if (ours.h == nullptr)
            return false;

        SECURITY_ATTRIBUTES inheritable = {sizeof(inheritable), nullptr, TRUE};
        theirs.reset(CreateFileW(name, input ? GENERIC_READ | FILE_WRITE_ATTRIBUTES : GENERIC_WRITE | FILE_READ_ATTRIBUTES, 0,
                                 &inheritable, OPEN_EXISTING, 0, nullptr));
        event.reset(CreateEventW(nullptr, TRUE, FALSE, nullptr));
        return theirs.h != nullptr && event.h != nullptr;
    }

    // this process's own, or NUL when it has none
    bool share(DWORD which)
    {
        auto own = GetStdHandle(which);
        HANDLE copy = nullptr;
        if (own != nullptr && own != INVALID_HANDLE_VALUE &&
            DuplicateHandle(GetCurrentProcess(), own, GetCurrentProcess(), &copy, 0, TRUE, DUPLICATE_SAME_ACCESS))
        {
            theirs.reset(copy);
            return true;
        }

        SECURITY_ATTRIBUTES inheritable = {sizeof(inheritable), nullptr, TRUE};
        theirs.reset(CreateFileW(L"NUL", GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, &inheritable,
                                 OPEN_EXISTING, 0, nullptr));
        return theirs.h != nullptr;
    }

    void prepare()
    {
        auto e = event.h;
        ResetEvent(e);
        overlapped = {};
        overlapped.hEvent = e;
    }

    // Goes on reading: false when there is nothing yet, or no more, and then `ours` is closed. A read of 0 bytes is
    // a write of 0 bytes, not the end.
    bool read()
    {
        if (ours.h == nullptr)
            return false;

        if (!pending)
        {
            buffer.resize(CHUNK);
            prepare();
            pending = ReadFile(ours.h, buffer.data(), static_cast<DWORD>(CHUNK), nullptr, &overlapped) ||
                      GetLastError() == ERROR_IO_PENDING;
        }

        DWORD count = 0;
        if (pending && GetOverlappedResult(ours.h, &overlapped, &count, FALSE))
        {
            pending = false;
            text->append(buffer.data(), count);
            return true;
        }

        if (pending && GetLastError() == ERROR_IO_INCOMPLETE)
            return false;

        pending = false;
        ours.close();
        return false;
    }

    // Goes on writing, and closes `ours` once all is written or the program takes no more.
    bool write(const char *&bytes, size_t &count, bool keep)
    {
        if (ours.h == nullptr)
            return false;

        if (!pending)
        {
            if (count == 0)
            {
                if (!keep)
                    ours.close();
                return false;
            }

            // a copy: what is under way must not be in memory the program may free
            buffer.assign(bytes, bytes + std::min(count, CHUNK));
            prepare();
            pending = WriteFile(ours.h, buffer.data(), static_cast<DWORD>(buffer.size()), nullptr, &overlapped) ||
                      GetLastError() == ERROR_IO_PENDING;
        }

        DWORD written = 0;
        if (pending && GetOverlappedResult(ours.h, &overlapped, &written, FALSE))
        {
            pending = false;
            bytes += written;
            count -= written;
            return true;
        }

        if (pending && GetLastError() == ERROR_IO_INCOMPLETE)
            return false;

        pending = false;
        ours.close();
        return false;
    }
};

static std::wstring full_path(const std::wstring &path)
{
    auto size = GetFullPathNameW(path.c_str(), 0, nullptr, nullptr);
    if (size == 0)
        return std::wstring();

    std::wstring full(size, L'\0');
    full.resize(GetFullPathNameW(path.c_str(), size, &full[0], nullptr));
    return full;
}

// `path` as it is from `directory`, which is a full path
static std::wstring path_from(const std::wstring &directory, const std::wstring &path)
{
    bool slash = !path.empty() && (path[0] == L'\\' || path[0] == L'/');
    bool drive = path.size() > 1 && path[1] == L':';
    // "C:x" is relative to that drive's own directory: as this process has it
    if (drive || (slash && path.size() > 1 && (path[1] == L'\\' || path[1] == L'/')))
        return full_path(path);

    // "\x" is from the root of the directory's drive
    if (slash && directory.size() > 1 && directory[1] == L':')
        return full_path(directory.substr(0, 2) + path);

    return full_path(directory + L"\\" + path);
}

static bool is_file(const std::wstring &path)
{
    auto attributes = path.empty() ? INVALID_FILE_ATTRIBUTES : GetFileAttributesW(path.c_str());
    return attributes != INVALID_FILE_ATTRIBUTES && (attributes & FILE_ATTRIBUTE_DIRECTORY) == 0;
}

static std::wstring extension(const std::wstring &path)
{
    auto name = path.substr(path.find_last_of(L"\\/") + 1);
    // full_path leaves them in a path that starts with "\\?\"
    name.erase(name.find_last_not_of(L". ") + 1);
    auto dot = name.rfind(L'.');
    return dot == std::wstring::npos ? std::wstring() : name.substr(dot);
}

static bool is_batch(const std::wstring &path)
{
    auto ext = extension(path);
    return _wcsicmp(ext.c_str(), L".bat") == 0 || _wcsicmp(ext.c_str(), L".cmd") == 0;
}

// The program `name` is in `directory`, or "". `batch` is set when a batch file has that name instead.
static std::wstring find_in(const std::wstring &directory, const std::wstring &name, bool &batch)
{
    // full_path takes away the dots and spaces at the end, which Windows does not see either: "x.bat." is x.bat
    auto path = path_from(directory, name);
    // a stream of a file, "x.bat::$DATA"
    if (path.find(L':', path.find_last_of(L'\\') + 1) != std::wstring::npos)
        return std::wstring();

    if (!extension(path).empty() && is_file(path))
    {
        if (!is_batch(path))
            return path;
        batch = true;
        return std::wstring();
    }

    for (auto ext : {L".com", L".exe"})
        if (is_file(path + ext))
            return path + ext;

    for (auto ext : {L".bat", L".cmd"})
        batch = batch || is_file(path + ext);
    return std::wstring();
}

// The program's file. Not left to CreateProcess, which looks in the current directory first.
static std::wstring find_program(const Child &child, const std::wstring &directory, bool &batch)
{
    auto name = widen(child.command.c_str());
    if (name.empty())
        return std::wstring();

    if (name.find_first_of(L"\\/:") != std::wstring::npos)
        return name.back() == L'\\' || name.back() == L'/' ? std::wstring() : find_in(directory, name, batch);

    std::wstring path;
    auto given = child.ownEnvironment ? find_variable(child.variables, "PATH") : nullptr;
    if (given != nullptr)
    {
        path = widen(given);
    }
    else
    {
        path.resize(GetEnvironmentVariableW(L"PATH", nullptr, 0));
        if (!path.empty())
            path.resize(GetEnvironmentVariableW(L"PATH", &path[0], static_cast<DWORD>(path.size())));
    }

    size_t start = 0;
    while (start <= path.size())
    {
        auto end = std::min(path.find(L';', start), path.size());
        auto entry = path.substr(start, end - start);
        entry.erase(std::remove(entry.begin(), entry.end(), L'"'), entry.end());
        start = end + 1;
        if (entry.empty())
            continue;

        auto found = find_in(path_from(directory, entry), name, batch);
        if (!found.empty())
            return found;
    }

    return std::wstring();
}

// Adds the argument so that the program's C runtime, or CommandLineToArgvW, reads it back as it is.
static void add_argument(std::wstring &line, const std::wstring &arg)
{
    if (!line.empty())
        line += L' ';

    if (!arg.empty() && arg.find_first_of(L" \t\n\v\"") == std::wstring::npos)
    {
        line += arg;
        return;
    }

    line += L'"';
    size_t slashes = 0;
    for (auto c : arg)
    {
        if (c == L'\\')
        {
            slashes++;
            continue;
        }

        // backslashes stand for themselves but before a quote, where each is written twice
        line.append(c == L'"' ? slashes * 2 + 1 : slashes, L'\\');
        slashes = 0;
        line += c;
    }

    line.append(slashes * 2, L'\\');
    line += L'"';
}

struct NameLess
{
    bool operator()(const std::wstring &a, const std::wstring &b) const
    {
        return CompareStringOrdinal(a.c_str(), -1, b.c_str(), -1, TRUE) == CSTR_LESS_THAN;
    }
};

// NAME=value, each ended by a 0, sorted by name, and one more 0
static std::wstring environment_block(const std::vector<std::string> &variables)
{
    std::map<std::wstring, std::wstring, NameLess> sorted;
    for (auto &variable : variables)
    {
        auto wide = widen(variable.c_str());
        auto equals = wide.find(L'=');
        sorted[wide.substr(0, equals)] = wide.substr(equals + 1);
    }

    // without it many programs do not start: Windows finds its own parts by it
    if (sorted.find(L"SYSTEMROOT") == sorted.end())
    {
        wchar_t root[MAX_PATH];
        auto length = GetEnvironmentVariableW(L"SYSTEMROOT", root, MAX_PATH);
        if (length > 0 && length < MAX_PATH)
            sorted[L"SYSTEMROOT"] = root;
    }

    std::wstring block;
    for (auto &variable : sorted)
    {
        block += variable.first + L"=" + variable.second;
        block += L'\0';
    }

    if (block.empty())
        block += L'\0';
    block += L'\0';
    return block;
}

struct Child::System
{
    Stream in, out, err;
    Handle process;

    void see_end(Child &child)
    {
        if (child.ended || WaitForSingleObject(process.h, 0) != WAIT_OBJECT_0)
            return;

        child.ended = true;
        DWORD code = 0;
        GetExitCodeProcess(process.h, &code);
        child.status = child.killed ? -1 : static_cast<int>(code);
    }
};

int Child::start()
{
    auto workingDirectory = full_path(directory.empty() ? L"." : widen(directory.c_str()));
    if (!directory.empty())
    {
        auto attributes = GetFileAttributesW(workingDirectory.c_str());
        if (attributes == INVALID_FILE_ATTRIBUTES)
            return fail(last_error(), "chdir", directory);
        if ((attributes & FILE_ATTRIBUTE_DIRECTORY) == 0)
            return fail(std::errc::not_a_directory, "chdir", directory);
    }

    bool batch = false;
    auto program = find_program(*this, workingDirectory, batch);
    if (program.empty())
    {
        if (!batch)
            return fail(std::errc::no_such_file_or_directory, "spawn", command);

        texts[CHILD_ERROR] = "EINVAL: a batch file runs only through cmd, spawn '" + command + "'";
        return -1;
    }

    std::wstring line;
    add_argument(line, widen(command.c_str()));
    for (auto &arg : args)
        add_argument(line, widen(arg.c_str()));
    if (line.size() > 32766)
        return fail(std::errc::argument_list_too_long, "spawn", command);

    system.reset(new System());
    auto &in = system->in, &out = system->out, &err = system->err;
    bool opened = (toStdin == TO_INHERIT ? in.share(STD_INPUT_HANDLE) : in.open(true, nullptr)) &&
                  (toStdout == TO_INHERIT ? out.share(STD_OUTPUT_HANDLE) : out.open(false, &texts[CHILD_STDOUT])) &&
                  (toStderr == TO_STDOUT || (toStderr == TO_INHERIT ? err.share(STD_ERROR_HANDLE)
                                                                    : err.open(false, &texts[CHILD_STDERR])));
    if (!opened)
        return fail(last_error(), "spawn", command);

    // The program gets these handles and no other: another thread may be starting one at the same time, whose handles
    // are inheritable now too.
    HANDLE handles[] = {in.theirs.h, out.theirs.h, toStderr == TO_STDOUT ? out.theirs.h : err.theirs.h};
    SIZE_T handlesSize = (toStderr == TO_STDOUT ? 2 : 3) * sizeof(HANDLE);
    SIZE_T size = 0;
    InitializeProcThreadAttributeList(nullptr, 1, 0, &size);
    std::vector<char> memory(size);
    auto attributes = reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(memory.data());
    if (!InitializeProcThreadAttributeList(attributes, 1, 0, &size))
        return fail(last_error(), "spawn", command);

    STARTUPINFOEXW startup = {};
    startup.StartupInfo.cb = sizeof(startup);
    startup.StartupInfo.dwFlags = STARTF_USESTDHANDLES;
    startup.StartupInfo.hStdInput = handles[0];
    startup.StartupInfo.hStdOutput = handles[1];
    startup.StartupInfo.hStdError = handles[2];
    startup.lpAttributeList = attributes;

    DWORD flags = EXTENDED_STARTUPINFO_PRESENT | CREATE_UNICODE_ENVIRONMENT;
    // or a program without a console would show one for each program it runs
    if (toStdout != TO_INHERIT && GetConsoleCP() == 0)
        flags |= CREATE_NO_WINDOW;

    auto block = ownEnvironment ? environment_block(variables) : std::wstring();
    PROCESS_INFORMATION info = {};
    std::error_code error;
    if (!UpdateProcThreadAttribute(attributes, 0, PROC_THREAD_ATTRIBUTE_HANDLE_LIST, handles, handlesSize, nullptr,
                                   nullptr) ||
        !CreateProcessW(program.c_str(), &line[0], nullptr, nullptr, TRUE, flags, ownEnvironment ? &block[0] : nullptr,
                        directory.empty() ? nullptr : workingDirectory.c_str(), &startup.StartupInfo, &info))
        error = last_error();
    DeleteProcThreadAttributeList(attributes);
    if (error)
        return fail(error, "spawn", command);

    system->process.reset(info.hProcess);
    CloseHandle(info.hThread);
    pid = static_cast<int>(info.dwProcessId);
    // or the ends of the streams would never be seen
    for (auto stream : {&in, &out, &err})
        stream->theirs.close();
    return 0;
}

int Child::serve(int until, const Deadline &limit)
{
    auto &in = system->in, &out = system->out, &err = system->err;
    for (;;)
    {
        bool more = in.write(input, inputLength, keepsInput);
        more = out.read() || more;
        more = err.read() || more;
        if (!more || until == UNTIL_ENDED)
            system->see_end(*this);
        auto result = check(until, limit);
        if (result != 2)
            return result;
        if (more)
            continue;

        HANDLE waits[4];
        DWORD count = 0;
        for (auto stream : {&in, &out, &err})
            if (stream->pending)
                waits[count++] = stream->event.h;
        if (!ended)
            waits[count++] = system->process.h;

        auto milliseconds = sooner(deadline.left(), limit.left());
        if (!ending)
            milliseconds = stop_slice(milliseconds);
        auto which = WaitForMultipleObjects(count, waits, FALSE, milliseconds < 0 ? INFINITE : milliseconds);
        if (which == WAIT_FAILED)
        {
            auto error = last_error();
            terminate(false);
            return fail(error, "spawn", command);
        }
    }
}

bool Child::terminate(bool last)
{
    if (system == nullptr || system->process.h == nullptr)
        return false;

    system->see_end(*this);
    bool cut = !ended;
    if (!ended)
    {
        killed = TerminateProcess(system->process.h, 1) || killed;
        // it ends soon, but not at once
        WaitForSingleObject(system->process.h, 5000);
        system->see_end(*this);
        ended = true;
    }

    for (auto stream : {&system->out, &system->err})
        for (size_t i = 0; last && i < LAST_CHUNKS && stream->read(); i++)
            ;
    cut = cut || open(CHILD_STDOUT) || open(CHILD_STDERR);
    for (auto stream : {&system->in, &system->out, &system->err})
        stream->finish();
    return cut;
}

bool Child::open(int which) const
{
    return system != nullptr && (which == CHILD_STDOUT ? system->out : system->err).ours.h != nullptr;
}

bool Child::accepts() const
{
    return system != nullptr && system->in.ours.h != nullptr;
}

bool Child::writing() const
{
    return accepts() && (inputLength > 0 || system->in.pending);
}

void Child::close_input()
{
    keepsInput = false;
    if (system != nullptr)
        system->in.finish();
}

void Child::pass_stop_on()
{
}

bool Child::kill(const std::string &signal, bool &known)
{
    known = signal == "SIGTERM" || signal == "SIGKILL" || signal == "SIGINT" || signal == "SIGQUIT" || signal == "SIGHUP";
    if (!known || system == nullptr)
        return false;

    system->see_end(*this);
    if (ended || !TerminateProcess(system->process.h, 1))
        return false;
    killed = true;
    return true;
}

#elif defined(__EMSCRIPTEN__) || defined(__wasm__)

struct Child::System
{
};

int Child::start()
{
    return fail(std::errc::function_not_supported, "spawn", command);
}

int Child::serve(int, const Deadline &)
{
    return 1;
}

bool Child::terminate(bool)
{
    return false;
}

bool Child::open(int) const
{
    return false;
}

bool Child::accepts() const
{
    return false;
}

bool Child::writing() const
{
    return false;
}

void Child::close_input()
{
}

void Child::pass_stop_on()
{
}

bool Child::kill(const std::string &, bool &known)
{
    known = true;
    return false;
}

#else

#include <csignal>
#include <fcntl.h>
#include <poll.h>
#include <pthread.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

extern char **environ;

struct Descriptor
{
    int fd = -1;

    Descriptor() = default;
    Descriptor(const Descriptor &) = delete;
    Descriptor &operator=(const Descriptor &) = delete;
    ~Descriptor()
    {
        close();
    }

    void close()
    {
        if (fd >= 0)
            ::close(fd);
        fd = -1;
    }

    // not 0, 1 or 2, which this process may have closed: the program's own go there
    bool above()
    {
        if (fd > 2)
            return true;

        int moved = fcntl(fd, F_DUPFD_CLOEXEC, 3);
        if (moved < 0)
            return false;
        close();
        fd = moved;
        return true;
    }
};

struct Pipe
{
    Descriptor read;
    Descriptor write;

    // closed in every program from the start, as another thread may be starting one
    bool open()
    {
        int fds[2];
        if (pipe2(fds, O_CLOEXEC) != 0)
            return false;
        read.fd = fds[0];
        write.fd = fds[1];
        return read.above() && write.above();
    }
};

static bool non_blocking(int fd)
{
    return fcntl(fd, F_SETFL, fcntl(fd, F_GETFL) | O_NONBLOCK) == 0;
}

static std::error_code last_error()
{
    return std::error_code(errno, std::generic_category());
}

// What there is to read, up to a chunk: false when there is nothing yet, or no more, and then `from` is closed.
static bool read_some(Descriptor &from, std::string &text)
{
    if (from.fd < 0)
        return false;

    char buffer[CHUNK];
    auto count = ::read(from.fd, buffer, sizeof(buffer));
    if (count > 0)
    {
        text.append(buffer, static_cast<size_t>(count));
        return true;
    }

    if (count < 0 && errno == EINTR)
        return true;
    if (count == 0 || errno != EAGAIN)
        from.close();
    return false;
}

static bool write_some(Descriptor &to, const char *&bytes, size_t &count, bool keep)
{
    if (to.fd < 0)
        return false;

    if (count > 0)
    {
        auto written = ::write(to.fd, bytes, std::min(count, CHUNK));
        if (written > 0)
        {
            bytes += written;
            count -= static_cast<size_t>(written);
            return true;
        }

        if (written < 0 && errno == EINTR)
            return true;
        if (written < 0 && errno == EAGAIN)
            return false;
    }
    else if (keep)
    {
        return false;
    }

    // all is written, or the program takes no more
    to.close();
    return false;
}

static std::string signal_name(int signal)
{
    switch (signal)
    {
    case SIGHUP:
        return "SIGHUP";
    case SIGINT:
        return "SIGINT";
    case SIGQUIT:
        return "SIGQUIT";
    case SIGILL:
        return "SIGILL";
    case SIGTRAP:
        return "SIGTRAP";
    case SIGABRT:
        return "SIGABRT";
    case SIGBUS:
        return "SIGBUS";
    case SIGFPE:
        return "SIGFPE";
    case SIGKILL:
        return "SIGKILL";
    case SIGUSR1:
        return "SIGUSR1";
    case SIGSEGV:
        return "SIGSEGV";
    case SIGUSR2:
        return "SIGUSR2";
    case SIGPIPE:
        return "SIGPIPE";
    case SIGALRM:
        return "SIGALRM";
    case SIGTERM:
        return "SIGTERM";
    case SIGCHLD:
        return "SIGCHLD";
    case SIGCONT:
        return "SIGCONT";
    case SIGSTOP:
        return "SIGSTOP";
    case SIGTSTP:
        return "SIGTSTP";
    case SIGTTIN:
        return "SIGTTIN";
    case SIGTTOU:
        return "SIGTTOU";
    case SIGWINCH:
        return "SIGWINCH";
    case SIGXCPU:
        return "SIGXCPU";
    case SIGXFSZ:
        return "SIGXFSZ";
    case SIGSYS:
        return "SIGSYS";
    default:
        return "SIG" + std::to_string(signal);
    }
}

// A SIGPIPE that writing to the program's stdin raises is of no use here, and would end this process.
struct NoPipeSignal
{
    sigset_t pipe;
    sigset_t before;
    bool waiting;

    NoPipeSignal()
    {
        sigset_t pending;
        sigpending(&pending);
        waiting = sigismember(&pending, SIGPIPE) == 1;
        sigemptyset(&pipe);
        sigaddset(&pipe, SIGPIPE);
        pthread_sigmask(SIG_BLOCK, &pipe, &before);
    }

    ~NoPipeSignal()
    {
        timespec none = {0, 0};
        if (!waiting)
            while (sigtimedwait(&pipe, nullptr, &none) < 0 && errno == EINTR)
                ;
        pthread_sigmask(SIG_SETMASK, &before, nullptr);
    }
};

// The signals that may come to the process as a whole. Not all signals: the collector stops the threads by signals of its
// own (SIGPWR and SIGXCPU), and fork waits for a collection under way, which would wait for this thread for ever. Those
// go to one thread, so a new process has none.
static sigset_t process_signals()
{
    sigset_t set;
    sigemptyset(&set);
    for (int signal : {SIGHUP, SIGINT, SIGQUIT, SIGTERM, SIGALRM, SIGVTALRM, SIGPROF, SIGUSR1, SIGUSR2, SIGCHLD, SIGCONT, SIGTSTP,
                       SIGTTIN, SIGTTOU, SIGWINCH, SIGIO, SIGURG})
        sigaddset(&set, signal);
    return set;
}

// A process that ignores SIGCHLD, as it does when what started it did, never learns how a program of its own ended.
static void hear_of_children()
{
    struct sigaction action;
    if (sigaction(SIGCHLD, nullptr, &action) != 0)
        return;

    bool ignored = (action.sa_flags & SA_SIGINFO) == 0 && action.sa_handler == SIG_IGN;
    if (!ignored && (action.sa_flags & SA_NOCLDWAIT) == 0)
        return;

    if (ignored)
        action.sa_handler = SIG_DFL;
    action.sa_flags &= ~SA_NOCLDWAIT;
    sigaction(SIGCHLD, &action, nullptr);
}

// what the program could not do, by way of a pipe that a program that starts closes
struct StartError
{
    int error;
    int inDirectory;
};

// Between fork and execve: only async-signal-safe calls, as another thread may have held any lock.
[[noreturn]] static void start_program(const int (&streams)[3], const char *directory, const std::vector<char *> &programs,
                                       char *const *argv, char *const *envp, const sigset_t &mask, int report)
{
    // a handler of this process must not run here; what it ignores the program ignores too, as it is with nohup
    for (int signal = 1; signal < NSIG; signal++)
    {
        struct sigaction action;
        if (sigaction(signal, nullptr, &action) == 0 && action.sa_handler != SIG_IGN && action.sa_handler != SIG_DFL)
        {
            memset(&action, 0, sizeof(action));
            action.sa_handler = SIG_DFL;
            sigaction(signal, &action, nullptr);
        }
    }

    sigprocmask(SIG_SETMASK, &mask, nullptr);

    StartError failure = {0, 0};
    for (int i = 0; i < 3 && failure.error == 0; i++)
        if (streams[i] >= 0 && dup2(streams[i], i) < 0)
            failure.error = errno;

    if (failure.error == 0 && directory != nullptr && chdir(directory) != 0)
        failure = {errno, 1};

    if (failure.error == 0)
    {
        // As execvp: the first that starts; one that may not be run is told of when no other is there. Not a directory of
        // the PATH that may not be searched, which says EACCES of a program that is nowhere.
        failure.error = ENOENT;
        for (auto program : programs)
        {
            execve(program, argv, envp);
            if (errno == EACCES)
            {
                if (programs.size() == 1 || access(program, F_OK) == 0)
                    failure.error = EACCES;
            }
            else if (errno != ENOENT && errno != ENOTDIR)
            {
                failure.error = errno;
                break;
            }
        }
    }

    auto written = write(report, &failure, sizeof(failure));
    (void)written;
    _exit(127);
}

struct Child::System
{
    Descriptor in, out, err;

    // looks whether it has ended, or waits for that: false when the system does not know
    bool see_end(Child &child, bool waits)
    {
        if (child.ended)
            return true;

        int result = 0;
        pid_t waited;
        while ((waited = waitpid(child.pid, &result, waits ? 0 : WNOHANG)) < 0 && errno == EINTR)
            ;
        if (waited <= 0)
            return waited == 0;

        child.ended = true;
        if (WIFSIGNALED(result))
            child.texts[CHILD_SIGNAL] = signal_name(WTERMSIG(result));
        else if (WIFEXITED(result))
            child.status = WEXITSTATUS(result);
        return true;
    }
};

int Child::start()
{
    // everything that takes memory is made before fork
    std::vector<std::string> candidates;
    if (command.find('/') != std::string::npos)
    {
        candidates.push_back(command);
    }
    else if (!command.empty())
    {
        auto path = ownEnvironment ? find_variable(variables, "PATH") : nullptr;
        if (path == nullptr)
            path = getenv("PATH");
#ifdef __ANDROID__
        std::string all = path == nullptr ? "/system/bin" : path;
#else
        std::string all = path == nullptr ? "/usr/bin:/bin" : path;
#endif
        size_t from = 0;
        while (from <= all.size())
        {
            auto end = std::min(all.find(':', from), all.size());
            // an empty entry is the current directory, by an old custom
            candidates.push_back((end == from ? "." : all.substr(from, end - from)) + "/" + command);
            from = end + 1;
        }
    }

    std::vector<char *> programs;
    for (auto &candidate : candidates)
        programs.push_back(&candidate[0]);

    std::vector<char *> argv;
    argv.push_back(&command[0]);
    for (auto &arg : args)
        argv.push_back(&arg[0]);
    argv.push_back(nullptr);

    std::map<std::string, char *> last;
    for (auto &variable : variables)
        last[variable.substr(0, variable.find('='))] = &variable[0];
    std::vector<char *> envp;
    for (auto &variable : last)
        envp.push_back(variable.second);
    envp.push_back(nullptr);

    Pipe in, out, err, report;
    bool feeds = toStdin == TO_PIPE, reads = toStdout == TO_PIPE, readsError = toStderr == TO_PIPE;
    if (!report.open() || (feeds && !in.open()) || (reads && !out.open()) || (readsError && !err.open()))
        return fail(last_error(), "spawn", command);
    if ((feeds && !non_blocking(in.write.fd)) || (reads && !non_blocking(out.read.fd)) ||
        (readsError && !non_blocking(err.read.fd)))
        return fail(last_error(), "spawn", command);

    // 1 is the program's stdout by the time its stderr is made
    const int streams[3] = {in.read.fd, out.write.fd, toStderr == TO_STDOUT ? 1 : err.write.fd};
    hear_of_children();
    sigset_t blocked = process_signals(), mask;
    pthread_sigmask(SIG_BLOCK, &blocked, &mask);
    auto forked = fork();
    if (forked == 0)
        start_program(streams, directory.empty() ? nullptr : directory.c_str(), programs, argv.data(),
                      ownEnvironment ? envp.data() : environ, mask, report.write.fd);
    auto forkError = errno;
    pthread_sigmask(SIG_SETMASK, &mask, nullptr);
    if (forked < 0)
        return fail(std::error_code(forkError, std::generic_category()), "spawn", command);

    in.read.close();
    out.write.close();
    err.write.close();
    report.write.close();

    StartError failure = {0, 0};
    ssize_t count;
    while ((count = ::read(report.read.fd, &failure, sizeof(failure))) < 0 && errno == EINTR)
        ;
    if (count == sizeof(failure))
    {
        while (waitpid(forked, nullptr, 0) < 0 && errno == EINTR)
            ;
        return fail(std::error_code(failure.error, std::generic_category()), failure.inDirectory ? "chdir" : "spawn",
                    failure.inDirectory ? directory : command);
    }

    system.reset(new System());
    std::swap(system->in.fd, in.write.fd);
    std::swap(system->out.fd, out.read.fd);
    std::swap(system->err.fd, err.read.fd);
    pid = static_cast<int>(forked);
    return 0;
}

int Child::serve(int until, const Deadline &limit)
{
    NoPipeSignal guard;
    auto &in = system->in, &out = system->out, &err = system->err;
    int pause = 1;
    for (;;)
    {
        bool more = write_some(in, input, inputLength, keepsInput);
        more = read_some(out, texts[CHILD_STDOUT]) || more;
        more = read_some(err, texts[CHILD_STDERR]) || more;

        // Only its end is waited for. There is nothing to poll for that, so it is in turns, unless there is nothing else.
        bool last = !ended && (until == UNTIL_ENDED || (until == UNTIL_ALL && out.fd < 0 && err.fd < 0));
        // Not before its stdin is closed too, or both would wait.
        bool alone = in.fd < 0 && out.fd < 0 && err.fd < 0 && !deadline.limited && !limit.limited && !stop_watched();
        if (last && !system->see_end(*this, alone))
        {
            auto error = last_error();
            // it is not known, so it must not be killed: the number may be another's by now
            ended = true;
            terminate(false);
            return fail(error, "spawn", command);
        }

        auto result = check(until, limit);
        if (result != 2)
            return result;
        if (more)
        {
            pause = 1;
            continue;
        }

        pollfd fds[3];
        nfds_t waits = 0;
        if (writing())
            fds[waits++] = {in.fd, POLLOUT, 0};
        if (out.fd >= 0)
            fds[waits++] = {out.fd, POLLIN, 0};
        if (err.fd >= 0)
            fds[waits++] = {err.fd, POLLIN, 0};

        auto milliseconds = sooner(deadline.left(), limit.left());
        if (!ending)
            milliseconds = stop_slice(milliseconds);
        if (last)
        {
            milliseconds = sooner(milliseconds, pause);
            pause = std::min(pause * 2, 20);
        }

        if (poll(fds, waits, milliseconds) < 0 && errno != EINTR)
        {
            auto error = last_error();
            terminate(false);
            return fail(error, "spawn", command);
        }
    }
}

bool Child::terminate(bool last)
{
    if (system == nullptr)
        return false;

    bool cut = system->see_end(*this, false) && !ended;
    if (cut)
    {
        killed = true;
        ::kill(pid, SIGKILL);
        system->see_end(*this, true);
    }

    ended = true;
    for (size_t i = 0; last && i < LAST_CHUNKS && read_some(system->out, texts[CHILD_STDOUT]); i++)
        ;
    for (size_t i = 0; last && i < LAST_CHUNKS && read_some(system->err, texts[CHILD_STDERR]); i++)
        ;
    cut = cut || open(CHILD_STDOUT) || open(CHILD_STDERR);
    system->in.close();
    system->out.close();
    system->err.close();
    return cut;
}

bool Child::open(int which) const
{
    return system != nullptr && (which == CHILD_STDOUT ? system->out : system->err).fd >= 0;
}

bool Child::accepts() const
{
    return system != nullptr && system->in.fd >= 0;
}

bool Child::writing() const
{
    return accepts() && inputLength > 0;
}

void Child::close_input()
{
    keepsInput = false;
    if (system != nullptr)
        system->in.close();
}

void Child::pass_stop_on()
{
    auto number = stop_signal();
    if (number == SIGTERM || number == SIGHUP)
        ::kill(pid, number);
}

bool Child::kill(const std::string &signal, bool &known)
{
    int number = 1;
    while (number < 32 && signal_name(number) != signal)
        number++;
    known = number < 32;
    if (!known || system == nullptr)
        return false;

    // one that has ended keeps its number until see_end hears of it, so this is no other program's
    if (!system->see_end(*this, false) || ended)
        return false;
    return ::kill(pid, number) == 0;
}

#endif

Child::Child() = default;
Child::~Child() = default;

extern "C" TSLANG_EXPORT Child *tslang_child_new(const char *command)
{
    auto child = new Child();
    child->command = command == nullptr ? "" : command;
    return child;
}

extern "C" TSLANG_EXPORT void tslang_child_add(Child *child, int what, const char *text)
{
    std::string value = text == nullptr ? "" : text;
    switch (what)
    {
    case ADD_ARGUMENT:
        child->args.push_back(value);
        break;
    case ADD_VARIABLE:
        child->variables.push_back(value);
        child->ownEnvironment = true;
        break;
    case ADD_DIRECTORY:
        child->directory = value;
        break;
    case ADD_ENVIRONMENT:
        child->ownEnvironment = true;
        break;
    }
}

// `count` is -1 for no input; `timeout` is in milliseconds, 0 for none. 0, or -1 when the program did not start, and
// the text CHILD_ERROR tells why.
extern "C" TSLANG_EXPORT int tslang_child_run(Child *child, const char *input, int count, int timeout, int inherit)
{
    child->input = count < 0 ? nullptr : input;
    child->inputLength = count < 0 ? 0 : static_cast<size_t>(count);
    child->toStdin = inherit != 0 && count < 0 ? TO_INHERIT : TO_PIPE;
    child->toStdout = child->toStderr = inherit != 0 ? TO_INHERIT : TO_PIPE;
    if (timeout > 0)
        child->deadline = Deadline(timeout);
    // what this program has written comes before what the other one writes
    if (inherit != 0)
        std::fflush(nullptr);

    // The collector looks for `input` on the stack, and not in a Child: this keeps it there until run is done.
    const char *volatile kept = input;
    auto result = child->run();
    (void)kept;
    return result;
}

// spawn: the program is started, and the call returns. `inherit` is for stdin and stdout; `toStderr` is a TO_*. 0, or -1.
extern "C" TSLANG_EXPORT int tslang_child_start(Child *child, int inherit, int toStderr, int timeout)
{
    child->toStdin = child->toStdout = inherit != 0 ? TO_INHERIT : TO_PIPE;
    child->toStderr = toStderr;
    child->keepsInput = true;
    if (timeout > 0)
        child->deadline = Deadline(timeout);
    if (inherit != 0 || toStderr == TO_INHERIT)
        std::fflush(nullptr);
    return child->start();
}

extern "C" TSLANG_EXPORT int tslang_child_pid(Child *child)
{
    return child->pid;
}

// All of it is written: 0, or -2 when the program does not take it.
extern "C" TSLANG_EXPORT int tslang_child_write(Child *child, const char *bytes, int count)
{
    child->input = bytes;
    child->inputLength = static_cast<size_t>(count);
    // as in tslang_child_run
    const char *volatile kept = bytes;
    auto result = child->accepts() ? child->serve(UNTIL_WRITTEN, Deadline()) : 1;
    (void)kept;
    auto left = child->inputLength;
    child->input = nullptr;
    child->inputLength = 0;
    if (result < 0)
        return -2;
    if (left == 0)
        return 0;
    child->fail(child->timedOut ? std::errc::timed_out : std::errc::broken_pipe, "write", child->command);
    return -2;
}

extern "C" TSLANG_EXPORT void tslang_child_close_input(Child *child)
{
    child->close_input();
}

// Waits until the next line (`line`), or anything at all, of stdout or stderr is there, and gives its length without its
// end; -1 when there is none, for the end or as the time is up, and -2 for an error. `timeout` is negative for none.
extern "C" TSLANG_EXPORT int tslang_child_next(Child *child, int which, int line, int timeout)
{
    int until = (line != 0 ? UNTIL_STDOUT_LINE : UNTIL_STDOUT_SOME) + which;
    // what is there is given without a look at the program, unless the time of its run is up
    if (child->deadline.late() || !child->done(until))
        if (child->serve(until, timeout < 0 ? Deadline() : Deadline(timeout)) < 0)
            return -2;

    auto length = child->unread(which);
    if (line == 0)
        return length == 0 ? -1 : static_cast<int>(length);

    if (!child->line(which))
        // the last one may have no end
        return length == 0 || child->open(which) ? -1 : static_cast<int>(length);

    length = child->searched[which] - child->taken[which];
    if (length > 0 && child->texts[which][child->searched[which] - 1] == '\r')
        length--;
    return static_cast<int>(length);
}

// takes what tslang_child_next has told the length of
extern "C" TSLANG_EXPORT void tslang_child_take(Child *child, int which, int line, char *buffer, int count)
{
    auto length = static_cast<size_t>(count);
    child->texts[which].copy(buffer, length, child->taken[which]);
    if (line != 0 && child->line(which))
        length = child->searched[which] + 1 - child->taken[which];
    child->take(which, length);
}

// whether all of stdout or stderr was read
extern "C" TSLANG_EXPORT int tslang_child_at_end(Child *child, int which)
{
    return !child->open(which) && child->unread(which) == 0 ? 1 : 0;
}

// 1 once it has ended, 0 when the time is up before, -2 for an error. `timeout` is negative for none.
extern "C" TSLANG_EXPORT int tslang_child_wait(Child *child, int timeout)
{
    if (child->ended)
        return 1;

    auto result = child->serve(UNTIL_ENDED, timeout < 0 ? Deadline() : Deadline(timeout));
    return result < 0 ? -2 : result;
}

// 1 when the signal was sent, 0 when the program has ended, -1 for a name that is none
extern "C" TSLANG_EXPORT int tslang_child_kill(Child *child, const char *signal)
{
    bool known = false;
    bool sent = child->kill(signal, known);
    return known ? sent ? 1 : 0 : -1;
}

// ends it when it runs; its status is still there
extern "C" TSLANG_EXPORT void tslang_child_close(Child *child)
{
    child->terminate(false);
}

extern "C" TSLANG_EXPORT int tslang_child_status(Child *child)
{
    return child->status;
}

extern "C" TSLANG_EXPORT int tslang_child_timed_out(Child *child)
{
    return child->timedOut ? 1 : 0;
}

extern "C" TSLANG_EXPORT int tslang_child_length(Child *child, int which)
{
    return static_cast<int>(child->texts[which].size());
}

extern "C" TSLANG_EXPORT void tslang_child_copy_to(Child *child, int which, char *buffer, int count)
{
    child->texts[which].copy(buffer, static_cast<size_t>(count));
}

extern "C" TSLANG_EXPORT void tslang_child_free(Child *child)
{
    delete child;
}
