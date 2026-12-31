#include <cstdio>
#include <cstdlib>
#include <mutex>
#include <string>

#include "stop.h"
#include "tslang_export.h"

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

// The program's print (#169): a tslang program exports `__tslang_puts`, the puts its print() lines go through - an
// executable's link exports it, and tslang.exe its own for the programs it runs (TypeScriptCompiler#1997). Under the
// JIT this library's CRT has a stdout of its own, so console.log's lines came out ahead of the print() lines before
// them whenever stdout was a pipe. A whole line goes through the program's puts where there is one; a program made
// by a compiler without it keeps this library's stdout, as before.
namespace
{
using PutsFn = void (*)(const char *);

PutsFn programPuts()
{
#ifdef _WIN32
    static PutsFn puts = reinterpret_cast<PutsFn>(GetProcAddress(GetModuleHandleW(nullptr), "__tslang_puts"));
    return puts;
#else
    // one CRT for the program and this library: its stdout is the program's
    return nullptr;
#endif
}

// the text of a line not ended yet (`process.stdout.write("a")`), written with the line's end, or before stdin is
// read (a prompt) or the process ends
std::mutex pendingMutex;
std::string pendingLine;

void writePendingOwn()
{
    std::lock_guard<std::mutex> lock(pendingMutex);
    if (!pendingLine.empty())
    {
        (void)std::fwrite(pendingLine.data(), 1, pendingLine.size(), stdout);
        pendingLine.clear();
    }

    std::fflush(stdout);
}

#ifdef _WIN32
// A console shows bytes by its output code page, which is seldom UTF-8, as every string here is: "é" came out as two other
// characters. The first text that goes to one sets it, turns escape sequences on, and gives both back when the program ends.
// A pipe or a file has the bytes as they are.
// (stdout and stderr are the same console, when both are one)
HANDLE console;
DWORD consoleMode;
UINT consoleCodePage;

void restoreConsole()
{
    SetConsoleOutputCP(consoleCodePage);
    SetConsoleMode(console, consoleMode);
}

// Ctrl+C ends the program without its exit; process.untilStopped is asked before this
BOOL WINAPI restoreOnControl(DWORD)
{
    restoreConsole();
    return FALSE;
}

// before text goes to stdout (1) or stderr (2)
void prepareOutput(int fileNo)
{
    static bool prepared[2];
    DWORD mode;
    if (console || prepared[fileNo == 2])
        return;

    prepared[fileNo == 2] = true;
    auto handle = GetStdHandle(fileNo == 2 ? STD_ERROR_HANDLE : STD_OUTPUT_HANDLE);
    if (!GetConsoleMode(handle, &mode))
        return;

    console = handle;
    consoleMode = mode;
    consoleCodePage = GetConsoleOutputCP();
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleMode(handle, mode | ENABLE_PROCESSED_OUTPUT | ENABLE_VIRTUAL_TERMINAL_PROCESSING);
    std::atexit(restoreConsole);
    SetConsoleCtrlHandler(restoreOnControl, TRUE);
}

// What was typed in a console and is not taken yet, as UTF-8. The C runtime reads a console by its input code page, where most
// characters are missing.
std::string typed;

bool isConsoleInput()
{
    DWORD mode;
    return GetConsoleMode(GetStdHandle(STD_INPUT_HANDLE), &mode) != 0;
}

// waits for one more line in `typed`; false at the end of the input: Ctrl+Z, or Ctrl+C
bool typeLine()
{
    auto input = GetStdHandle(STD_INPUT_HANDLE);
    wchar_t part[512];
    char text[3 * 512];
    DWORD count = 0;
    for (auto first = true;; first = false)
    {
        SetLastError(0);
        if (!ReadConsoleW(input, part, 511, &count, nullptr) || count == 0 || (first && part[0] == 26))
        {
            // Ctrl+C looks like the end of the input, and what it does is done by a thread of its own, a moment later at times:
            // it ends the program, or tells process.untilStopped, which must not end before it as if nothing had stopped it.
            for (int i = 0; i < 20 && GetLastError() == ERROR_OPERATION_ABORTED && !stop_pending(); i++)
            {
                Sleep(10);
                SetLastError(ERROR_OPERATION_ABORTED);
            }

            return !first;
        }

        // both halves of a character are made UTF-8 together
        DWORD more = 0;
        if (IS_HIGH_SURROGATE(part[count - 1]) && ReadConsoleW(input, part + count, 1, &more, nullptr))
            count += more;

        typed.append(text, WideCharToMultiByte(CP_UTF8, 0, part, static_cast<int>(count), text, sizeof(text), nullptr, nullptr));
        if (part[count - 1] == L'\n')
            return true;
    }
}
#else
void prepareOutput(int)
{
}
#endif
} // namespace

#ifdef _WIN32
// for wrappers/console.cpp: whether stdout (1) or stderr (2) is a console that takes escape sequences
bool stdio_takes_escapes(int fileNo)
{
    prepareOutput(fileNo);
    DWORD mode;
    return GetConsoleMode(GetStdHandle(fileNo == 2 ? STD_ERROR_HANDLE : STD_OUTPUT_HANDLE), &mode)
        && (mode & ENABLE_VIRTUAL_TERMINAL_PROCESSING) != 0;
}
#endif

// console.log/warn/error route through here rather than the raw write()/_write()
// file-descriptor call, so that their output shares one buffer with print(), which
// lowers to puts(). Mixing the two channels reorders output whenever stdout is not
// a terminal - under a pipe, a redirect, or the VSCode debug console, stdio turns
// fully buffered and holds print()'s text until exit while a bare write() goes
// straight to the fd. fileNo matches the POSIX numbering the callers already use.
//
// The flush at the end of each line is not optional. In JIT mode this wrapper runs
// against the default-lib DLL's own CRT (the wrappers are built /MT, so the DLL
// carries a private static CRT) while print()'s puts() binds to the host tslang.exe
// CRT - two independent stdout buffers. The DLL's buffer is never flushed on exit
// there, so without this the output is lost outright rather than merely reordered.
// Flushing on the terminating newline costs one flush per console.log, not per call.
extern "C" TSLANG_EXPORT void stdio_write(int fileNo, const char *s, int count)
{
    if (count <= 0 || s == nullptr)
    {
        return;
    }

    prepareOutput(fileNo);
    if (fileNo != 2)
    {
        if (auto puts = programPuts())
        {
            static std::once_flag atExit;
            std::call_once(atExit, []() { std::atexit(writePendingOwn); });

            std::lock_guard<std::mutex> lock(pendingMutex);
            pendingLine.append(s, static_cast<std::size_t>(count));
            std::size_t start = 0;
            for (auto end = pendingLine.find('\n'); end != std::string::npos; end = pendingLine.find('\n', start))
            {
                // (puts ends the line itself)
                puts(pendingLine.substr(start, end - start).c_str());
                start = end + 1;
            }

            pendingLine.erase(0, start);
            return;
        }
    }

    std::FILE *stream = fileNo == 2 ? stderr : stdout;
    (void)std::fwrite(s, 1, static_cast<std::size_t>(count), stream);

    if (s[count - 1] == '\n')
    {
        std::fflush(stream);
    }
}

// console.readLine(): stdio_read_line reads the next line of stdin into a per-thread buffer and gives its
// length (without the line break, "\n" or "\r\n"), or -1 at the end of input; stdio_line_copy_to
// then copies it into a buffer the program owns, the way fetch() takes a response body.
//
// Reading through this wrapper rather than a getchar() the program declares itself matters under
// the JIT: as with stdio_write above, this runs against the default-lib DLL's own CRT, whose stdin
// buffer is not the host's, so a program mixing the two would lose whatever one of them buffered.
static thread_local std::string currentLine;

extern "C" TSLANG_EXPORT int stdio_read_line()
{
    // before reading, so a prompt written with console.log/stdio_write without a line break shows
    writePendingOwn();

    currentLine.clear();

    auto read = false;
#ifdef _WIN32
    if (isConsoleInput())
    {
        read = !typed.empty() || typeLine();
        auto end = typed.find('\n');
        currentLine = typed.substr(0, end);
        typed.erase(0, end == std::string::npos ? end : end + 1);
    }
    else
#endif
    for (int c; (c = std::fgetc(stdin)) != EOF;)
    {
        read = true;
        if (c == '\n')
        {
            break;
        }

        currentLine.push_back(static_cast<char>(c));
    }

    if (!read)
    {
        return -1;
    }

    if (!currentLine.empty() && currentLine.back() == '\r')
    {
        currentLine.pop_back();
    }

    return static_cast<int>(currentLine.size());
}

extern "C" TSLANG_EXPORT void stdio_line_copy_to(char *buffer, int count)
{
    if (buffer == nullptr || count <= 0)
    {
        return;
    }

    auto size = currentLine.size() < static_cast<std::size_t>(count) ? currentLine.size() : static_cast<std::size_t>(count);
    currentLine.copy(buffer, size);
}

// Stdio.read / readAll / write / writeError (src/generics/lib.generics.ts): bytes as they are.
//
// On Windows stdin and stdout are text streams, which turn "\n" into "\r\n" on the way out and
// end the input at a 0x1A byte on the way in, so each of these puts its stream in binary mode for
// the call and gives it back its own mode after: console.log and console.readLine keep text mode.
// _setmode flushes nothing itself, hence the fflush of an output stream before each switch; never
// of stdin, where the C runtime would throw away what it has buffered (a readLine's read-ahead).
static void flush_output(std::FILE *stream)
{
    if (stream != stdin)
    {
        std::fflush(stream);
    }
}

#ifdef _WIN32
#include <fcntl.h>
#include <io.h>

static int set_binary(std::FILE *stream)
{
    flush_output(stream);
    return _setmode(_fileno(stream), _O_BINARY);
}

static void restore_mode(std::FILE *stream, int mode)
{
    flush_output(stream);
    if (mode != -1)
    {
        _setmode(_fileno(stream), mode);
    }
}
#else
static int set_binary(std::FILE *stream)
{
    flush_output(stream);
    return -1;
}

static void restore_mode(std::FILE *stream, int)
{
    flush_output(stream);
}
#endif

// Up to `count` bytes of stdin into `buffer`: how many it read. It fills the buffer unless the
// input ends first, so fewer than `count` means the end of input, and 0 that nothing was left.
extern "C" TSLANG_EXPORT int stdio_read(char *buffer, int count)
{
    if (buffer == nullptr || count <= 0)
    {
        return 0;
    }

    // a prompt written without a line break shows before the program waits for input
    std::fflush(stdout);

#ifdef _WIN32
    if (isConsoleInput())
    {
        auto size = static_cast<std::size_t>(count);
        while (typed.size() < size && typeLine())
        {
        }

        auto taken = typed.copy(buffer, size);
        typed.erase(0, taken);
        return static_cast<int>(taken);
    }
#endif

    auto mode = set_binary(stdin);
    auto read = std::fread(buffer, 1, static_cast<std::size_t>(count), stdin);
    restore_mode(stdin, mode);
    return static_cast<int>(read);
}

// `count` bytes to stdout (fileNo 1) or stderr (2), flushed: under the JIT nothing flushes this
// library's stdout at exit (see stdio_write), and bytes need not end with a line break.
extern "C" TSLANG_EXPORT int stdio_write_bytes(int fileNo, const char *bytes, int count)
{
    if (bytes == nullptr || count <= 0)
    {
        return 0;
    }

    prepareOutput(fileNo);
    std::FILE *stream = fileNo == 2 ? stderr : stdout;
    auto mode = set_binary(stream);
    auto written = std::fwrite(bytes, 1, static_cast<std::size_t>(count), stream);
    restore_mode(stream, mode);
    return static_cast<int>(written);
}
