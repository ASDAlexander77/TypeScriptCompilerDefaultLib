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
} // namespace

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
    int c;
    while ((c = std::fgetc(stdin)) != EOF)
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
#ifdef _WIN32
        // Ctrl+C looks like the end of a console's input, and its handler runs on a thread of its own, a moment later at times:
        // process.untilStopped must not end before it, as if nothing had stopped it.
        DWORD mode;
        for (int i = 0; i < 20 && stop_watched() && !stop_pending() && GetConsoleMode(GetStdHandle(STD_INPUT_HANDLE), &mode); i++)
        {
            Sleep(10);
        }
#endif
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

    std::FILE *stream = fileNo == 2 ? stderr : stdout;
    auto mode = set_binary(stream);
    auto written = std::fwrite(bytes, 1, static_cast<std::size_t>(count), stream);
    restore_mode(stream, mode);
    return static_cast<int>(written);
}
