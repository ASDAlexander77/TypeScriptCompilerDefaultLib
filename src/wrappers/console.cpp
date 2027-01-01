// console.time, console.count and the terminal (src/generics/lib.generics.ts): when each label began, and how often each was counted.
// Here and not in a Map of the generics, which is made in each program, also in one that never asks for the time.
// They belong to the program: any thread may end what another began.

#include <cstdlib>
#include <cstring>
#include <mutex>
#include <string>
#include <vector>

#include "tslang_export.h"

#if defined(_WIN32)
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#elif !defined(__EMSCRIPTEN__) && !defined(__wasm__)
#define TSLANG_TTY
#include <csignal>
#include <sys/ioctl.h>
#include <termios.h>
#include <unistd.h>
#endif

namespace
{
struct Label
{
    std::string name;
    double value;
};

std::mutex lock;
// a few at a time: looked through one by one
std::vector<Label> timers;
std::vector<Label> counts;

Label *find(std::vector<Label> &labels, const char *name)
{
    for (auto &label : labels)
    {
        if (label.name == name)
            return &label;
    }

    return nullptr;
}

void remove(std::vector<Label> &labels, Label *label)
{
    labels.erase(labels.begin() + (label - labels.data()));
}
} // namespace

// 1; 0 when the label runs already
extern "C" TSLANG_EXPORT int tslang_console_timer_start(const char *name, double now)
{
    std::lock_guard<std::mutex> guard(lock);
    if (find(timers, name))
        return 0;

    timers.push_back({name, now});
    return 1;
}

// when it began, or -1 for one that does not run. `end`: it runs no longer
extern "C" TSLANG_EXPORT double tslang_console_timer(const char *name, int end)
{
    std::lock_guard<std::mutex> guard(lock);
    auto *timer = find(timers, name);
    if (!timer)
        return -1;

    auto start = timer->value;
    if (end)
        remove(timers, timer);
    return start;
}

// how often it was counted, with this time
extern "C" TSLANG_EXPORT double tslang_console_count(const char *name)
{
    std::lock_guard<std::mutex> guard(lock);
    auto *count = find(counts, name);
    if (count)
        return ++count->value;

    counts.push_back({name, 1});
    return 1;
}

// 1; 0 for one that was not counted
extern "C" TSLANG_EXPORT int tslang_console_count_reset(const char *name)
{
    std::lock_guard<std::mutex> guard(lock);
    auto *count = find(counts, name);
    if (!count)
        return 0;

    remove(counts, count);
    return 1;
}

// The terminal: console.isTerminal, columns, styleText, clear and readHidden.

extern "C" int stdio_read_line();
extern "C" int stdio_write_bytes(int fileNo, const char *bytes, int count);
bool stdio_takes_escapes(int fileNo);

// 0 stdin, 1 stdout, 2 stderr
extern "C" TSLANG_EXPORT int tslang_console_is_terminal(int stream)
{
#if defined(_WIN32)
    DWORD mode;
    auto name = stream == 0 ? STD_INPUT_HANDLE : stream == 1 ? STD_OUTPUT_HANDLE : STD_ERROR_HANDLE;
    return GetConsoleMode(GetStdHandle(name), &mode) ? 1 : 0;
#elif defined(TSLANG_TTY)
    return isatty(stream);
#else
    (void)stream;
    return 0;
#endif
}

// how many characters a line of stdout has; 0 when it is no terminal, or does not tell
extern "C" TSLANG_EXPORT int tslang_console_columns()
{
#if defined(_WIN32)
    CONSOLE_SCREEN_BUFFER_INFO info;
    if (GetConsoleScreenBufferInfo(GetStdHandle(STD_OUTPUT_HANDLE), &info))
        return info.srWindow.Right - info.srWindow.Left + 1;
#elif defined(TSLANG_TTY)
    winsize size;
    if (ioctl(1, TIOCGWINSZ, &size) == 0)
        return size.ws_col;
#endif
    return 0;
}

// whether the stream shows escape sequences
static bool takes_escapes(int stream)
{
#if defined(_WIN32)
    return stdio_takes_escapes(stream);
#else
    auto *term = std::getenv("TERM");
    return tslang_console_is_terminal(stream) && !(term && std::strcmp(term, "dumb") == 0);
#endif
}

// Not by stdio_write, which keeps text until its line ends.
extern "C" TSLANG_EXPORT void tslang_console_clear()
{
    if (takes_escapes(1))
        stdio_write_bytes(1, "\x1b[1;1H\x1b[0J", 10);
}

// The numbers of a style, 100 * the one that begins it + the one that ends it; 0 when the stream is to have none.
extern "C" TSLANG_EXPORT int tslang_console_style(const char *style, int stream)
{
    auto *force = std::getenv("FORCE_COLOR");
    auto *none = std::getenv("NO_COLOR");
    if (force && *force ? std::strcmp(force, "0") == 0 : (none && *none) || !takes_escapes(stream))
        return 0;

    static const struct
    {
        const char *name;
        int numbers;
    } styles[] = {{"bold", 122}, {"dim", 222}, {"italic", 323}, {"underline", 424}, {"inverse", 727}, {"red", 3139},
        {"green", 3239}, {"yellow", 3339}, {"blue", 3439}, {"magenta", 3539}, {"cyan", 3639}, {"white", 3739}, {"gray", 9039}};
    for (auto &known : styles)
    {
        if (std::strcmp(known.name, style) == 0)
            return known.numbers;
    }

    return 0;
}

// stdio_read_line without showing what is typed. The terminal shows it again whatever ends this, a signal too.
#if defined(_WIN32)
static DWORD shown;

static BOOL WINAPI show_again(DWORD)
{
    SetConsoleMode(GetStdHandle(STD_INPUT_HANDLE), shown);
    // and then what it does otherwise
    return FALSE;
}
#elif defined(TSLANG_TTY)
static const int ENDS[] = {SIGINT, SIGTERM, SIGHUP, SIGQUIT};
static struct sigaction others[4];
static termios shown;

static void show_again(int signal)
{
    tcsetattr(0, TCSANOW, &shown);
    // what it does otherwise: it comes again once this returns
    for (int i = 0; i < 4; i++)
    {
        if (ENDS[i] == signal)
            sigaction(signal, &others[i], nullptr);
    }

    raise(signal);
}
#endif

extern "C" TSLANG_EXPORT int tslang_console_read_hidden()
{
#if defined(_WIN32)
    auto input = GetStdHandle(STD_INPUT_HANDLE);
    if (!GetConsoleMode(input, &shown))
        return stdio_read_line();

    SetConsoleCtrlHandler(show_again, TRUE);
    SetConsoleMode(input, (shown & ~ENABLE_ECHO_INPUT) | ENABLE_LINE_INPUT | ENABLE_PROCESSED_INPUT);
    auto length = stdio_read_line();
    SetConsoleMode(input, shown);
    SetConsoleCtrlHandler(show_again, FALSE);
    return length;
#elif defined(TSLANG_TTY)
    if (tcgetattr(0, &shown) != 0)
        return stdio_read_line();

    for (int i = 0; i < 4; i++)
    {
        sigaction(ENDS[i], nullptr, &others[i]);
        if ((others[i].sa_flags & SA_SIGINFO) == 0 && others[i].sa_handler == SIG_IGN)
            continue;

        // no SA_RESTART, as in stop.cpp
        struct sigaction action = {};
        action.sa_handler = show_again;
        sigemptyset(&action.sa_mask);
        sigaction(ENDS[i], &action, nullptr);
    }

    auto hidden = shown;
    hidden.c_lflag &= ~static_cast<tcflag_t>(ECHO);
    // the end of the line is shown
    hidden.c_lflag |= ICANON | ISIG | ECHONL;
    tcsetattr(0, TCSAFLUSH, &hidden);
    auto length = stdio_read_line();
    tcsetattr(0, TCSAFLUSH, &shown);
    for (int i = 0; i < 4; i++)
        sigaction(ENDS[i], &others[i], nullptr);
    return length;
#else
    return stdio_read_line();
#endif
}
