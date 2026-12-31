// console.time and console.count (src/generics/lib.generics.ts): when each label began, and how often each was counted.
// Here and not in a Map of the generics, which is made in each program, also in one that never asks for the time.
// They belong to the program: any thread may end what another began.

#include <mutex>
#include <string>
#include <vector>

#include "tslang_export.h"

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
