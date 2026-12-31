// process.untilStopped (src/generics/lib.generics.ts): Ctrl+C, and whatever else asks a program to end, ends what its
// thread waits for. See docs/process-fs.md.
//
// What comes only sets `requested`. The thread sees it by itself: while it is watched, it waits in steps (stop_slice).

#include "stop.h"

#include <atomic>
#include <cstdint>

#include "tslang_export.h"

#if defined(_WIN32)
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#elif !defined(__EMSCRIPTEN__) && !defined(__wasm__)
#define TSLANG_STOP_SIGNALS
#include <cerrno>
#include <csignal>
#include <ctime>
#include <pthread.h>
#endif

// the longest step
static const int STEP = 50;
// what comes so soon after the first is the first again, by another way
static const int64_t SAME = 200;

// signal handlers use them
static std::atomic<bool> requested{false};
static std::atomic<int> number{0};
static std::atomic<int64_t> firstAt{0};
// the thread that runs untilStopped, 0 for none
static std::atomic<uintptr_t> owner{0};
// the owner's own
static int depth = 0;
static bool told = false;
static bool held = false;
// a TypeScript function that throws
typedef void (*Fail)();
static Fail thrower = nullptr;

static uintptr_t this_thread()
{
#if defined(_WIN32)
    return GetCurrentThreadId();
#elif defined(TSLANG_STOP_SIGNALS)
    return reinterpret_cast<uintptr_t>(reinterpret_cast<void *>(pthread_self()));
#else
    return 1;
#endif
}

// whether it is another one, which ends the program
static bool request(int signal, int64_t now)
{
    if (requested)
        return now - firstAt > SAME;

    firstAt = now;
    number = signal;
    requested = true;
    return false;
}

#if defined(_WIN32)

// on a thread of its own
static BOOL WINAPI on_control(DWORD event)
{
    if (owner == 0 || request(0, static_cast<int64_t>(GetTickCount64())))
        return FALSE;

    // The window closes, or the user logs off: the program ends once this returns, or in a few seconds.
    if (event != CTRL_C_EVENT && event != CTRL_BREAK_EVENT)
        Sleep(INFINITE);
    return TRUE;
}

static void listen(bool on)
{
    SetConsoleCtrlHandler(on_control, on);
}

#elif defined(TSLANG_STOP_SIGNALS)

static const int SIGNALS[] = {SIGINT, SIGTERM, SIGHUP};
static struct sigaction before[3];

static void on_signal(int signal)
{
    auto error = errno;
    timespec now;
    clock_gettime(CLOCK_MONOTONIC, &now);
    if (request(signal, static_cast<int64_t>(now.tv_sec) * 1000 + now.tv_nsec / 1000000))
    {
        // it is blocked until this returns, and then ends the program
        ::signal(signal, SIG_DFL);
        raise(signal);
    }

    errno = error;
}

static void listen(bool on)
{
    for (int i = 0; i < 3; i++)
    {
        if (!on)
        {
            sigaction(SIGNALS[i], &before[i], nullptr);
            continue;
        }

        sigaction(SIGNALS[i], nullptr, &before[i]);
        if ((before[i].sa_flags & SA_SIGINFO) == 0 && before[i].sa_handler == SIG_IGN)
            continue;

        // no SA_RESTART: console.readLine then ends as at the end of the input, which is what Windows makes of Ctrl+C
        struct sigaction action = {};
        action.sa_handler = on_signal;
        sigemptyset(&action.sa_mask);
        sigaction(SIGNALS[i], &action, nullptr);
    }
}

#else

static void listen(bool)
{
}

#endif

bool stop_watched()
{
    return owner != 0 && owner == this_thread() && !told && !held;
}

bool stop_pending()
{
    return requested && stop_watched();
}

bool stop_take()
{
    if (!stop_pending())
        return false;

    told = true;
    return true;
}

int stop_slice(int milliseconds)
{
    if (!stop_watched())
        return milliseconds;
    if (requested)
        return 0;
    return milliseconds < 0 || milliseconds > STEP ? STEP : milliseconds;
}

void stop_hold(bool holds)
{
    if (owner != 0 && owner == this_thread())
        held = holds;
}

int stop_signal()
{
    return number;
}

// 1; 0 within another one, and -1 when another thread runs one
extern "C" TSLANG_EXPORT int tslang_stop_begin(Fail fail)
{
    auto self = this_thread();
    if (owner == self)
    {
        depth++;
        return 0;
    }

    uintptr_t none = 0;
    if (!owner.compare_exchange_strong(none, self))
        return -1;

    depth = 1;
    told = held = false;
    requested = false;
    number = 0;
    thrower = fail;
    listen(true);
    return 1;
}

// whether it was stopped
extern "C" TSLANG_EXPORT int tslang_stop_end()
{
    if (--depth == 0)
    {
        listen(false);
        owner = 0;
    }

    return requested ? 1 : 0;
}

// The error goes through this function, which has nothing to clean up. noexcept(false), as cl takes it that what is extern "C"
// throws nothing.
extern "C" TSLANG_EXPORT void tslang_stop_end_wait() noexcept(false)
{
    if (stop_take())
        thrower();
}

extern "C" TSLANG_EXPORT int tslang_stop_pending()
{
    return stop_pending() ? 1 : 0;
}

extern "C" TSLANG_EXPORT int tslang_stop_watched()
{
    return stop_watched() ? 1 : 0;
}

extern "C" TSLANG_EXPORT int tslang_stop_requested()
{
    return owner != 0 && requested ? 1 : 0;
}

// as a signal does, but never the second one: for the tests
extern "C" TSLANG_EXPORT void tslang_stop_request()
{
    if (owner != 0)
        request(0, firstAt);
}
