// fs.watch (src/generics/lib.generics.ts): waits for changes in a directory, by the system's own notifications, on the
// calling thread. See docs/process-fs.md.
//
// A handle is one directory. The system keeps what happens between two calls, up to a limit; past it, `lost` is set, and
// the caller is told that anything may have changed.

#include "os_text.h"

#include <algorithm>
#include <chrono>
#include <climits>
#include <cstring>
#include <memory>
#include <set>
#include <string>
#include <system_error>
#include <vector>

#include "stop.h"
#include "tslang_export.h"

using Clock = std::chrono::steady_clock;

// One save is several changes: it is over when there was none for so long, or when it has gone on for so long.
static const int QUIET = 50;
static const int LONGEST = 1000;

struct Watcher
{
    std::string path;
    bool recursive = false;
    std::vector<std::string> ignored;

    // relative to `path`, with "/"
    std::set<std::string> changed;
    bool lost = false;
    // the directory itself is not there any more
    bool gone = false;

    std::vector<std::string> entries;
    std::string text;

    struct System;
    std::unique_ptr<System> system;

    Watcher();
    ~Watcher();

    int fail(const std::error_code &ec)
    {
        text = error_message(ec, "watch", path.c_str());
        return -2;
    }

    int fail(std::errc error)
    {
        return fail(std::make_error_code(error));
    }

    static bool same(const std::string &a, const std::string &b)
    {
#ifdef _WIN32
        return _stricmp(a.c_str(), b.c_str()) == 0;
#else
        return a == b;
#endif
    }

    // whether a part of the path has one of the names
    bool ignores(const std::string &relative) const
    {
        for (size_t from = 0; from <= relative.size();)
        {
            auto end = std::min(relative.find('/', from), relative.size());
            auto part = relative.substr(from, end - from);
            for (auto &name : ignored)
                if (same(part, name))
                    return true;
            from = end + 1;
        }

        return false;
    }

    // whether the change is one to tell of
    bool add(const std::string &relative)
    {
        if (relative.empty() || ignores(relative))
            return false;
        changed.insert(relative);
        return true;
    }

    // 0, or -2 and the message is in text
    int start();
    // Waits that long at most, -1 for ever, and takes what there is: 1 when there was a change to tell of, 0 for none, and
    // -2 for an error.
    int collect(int milliseconds);

    // how many entries there are, 0 when the time is up
    int wait(int milliseconds)
    {
        entries.clear();
        auto start = Clock::now();
        auto passed = [&start]() {
            return static_cast<int>(std::min<long long>(
                std::chrono::duration_cast<std::chrono::milliseconds>(Clock::now() - start).count(), INT_MAX));
        };

        while (changed.empty() && !lost)
        {
            if (gone)
                return fail(std::errc::no_such_file_or_directory);

            auto left = milliseconds < 0 ? -1 : std::max(milliseconds - passed(), 0);
            auto result = collect(stop_slice(left));
            if (result < 0)
                return result;
            if (result == 0 && (left == 0 || stop_pending()))
                return 0;
        }

        start = Clock::now();
        while (!gone && passed() < LONGEST)
        {
            // in one wait of QUIET there may be changes that are not told of, and they do not make it longer
            auto quiet = Clock::now() + std::chrono::milliseconds(QUIET);
            int result = 0;
            while (result == 0 && !gone)
            {
                auto left = std::chrono::duration_cast<std::chrono::milliseconds>(quiet - Clock::now()).count();
                if (left <= 0)
                    break;
                result = collect(static_cast<int>(left));
            }

            if (result < 0)
                return result;
            if (result == 0)
                break;
        }

        if (lost)
            entries.push_back(".");
        else
            entries.assign(changed.begin(), changed.end());
        changed.clear();
        lost = false;
        return static_cast<int>(entries.size());
    }
};

#if defined(_WIN32)

struct Watcher::System
{
    HANDLE directory = INVALID_HANDLE_VALUE;
    HANDLE event = nullptr;
    OVERLAPPED overlapped = {};
    bool pending = false;
    // with its long names, and a separator at its end
    std::wstring full;
    // 64 KB is the most a network drive takes
    alignas(DWORD) char buffer[65536];

    ~System()
    {
        if (pending)
        {
            CancelIoEx(directory, &overlapped);
            DWORD count = 0;
            GetOverlappedResult(directory, &overlapped, &count, TRUE);
        }

        if (directory != INVALID_HANDLE_VALUE)
            CloseHandle(directory);
        if (event != nullptr)
            CloseHandle(event);
    }

    bool read(bool recursive)
    {
        ResetEvent(event);
        overlapped = {};
        overlapped.hEvent = event;
        const DWORD what = FILE_NOTIFY_CHANGE_FILE_NAME | FILE_NOTIFY_CHANGE_DIR_NAME | FILE_NOTIFY_CHANGE_SIZE |
                           FILE_NOTIFY_CHANGE_LAST_WRITE;
        pending = ReadDirectoryChangesW(directory, buffer, sizeof(buffer), recursive, what, nullptr, &overlapped, nullptr) != 0;
        return pending;
    }
};

static std::error_code last_error()
{
    return std::error_code(static_cast<int>(GetLastError()), std::system_category());
}

static std::wstring long_path(const std::wstring &path)
{
    auto size = GetLongPathNameW(path.c_str(), nullptr, 0);
    if (size == 0)
        return path;

    std::wstring result(size, L'\0');
    result.resize(GetLongPathNameW(path.c_str(), &result[0], size));
    return result;
}

int Watcher::start()
{
    auto wide = widen(path.c_str());
    auto attributes = GetFileAttributesW(wide.c_str());
    if (attributes == INVALID_FILE_ATTRIBUTES)
        return fail(last_error());
    if ((attributes & FILE_ATTRIBUTE_DIRECTORY) == 0)
        return fail(std::errc::not_a_directory);

    system.reset(new System());
    auto size = GetFullPathNameW(wide.c_str(), 0, nullptr, nullptr);
    std::wstring full(size, L'\0');
    full.resize(GetFullPathNameW(wide.c_str(), size, &full[0], nullptr));
    system->full = long_path(full);
    if (system->full.empty() || system->full.back() != L'\\')
        system->full += L'\\';

    system->event = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    // others may do with it what they like, remove it as well
    system->directory = CreateFileW(wide.c_str(), FILE_LIST_DIRECTORY, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                                    nullptr, OPEN_EXISTING, FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OVERLAPPED, nullptr);
    if (system->event == nullptr || system->directory == INVALID_HANDLE_VALUE || !system->read(recursive))
        return fail(last_error());
    return 0;
}

int Watcher::collect(int milliseconds)
{
    if (!system->pending && !system->read(recursive))
    {
        auto error = last_error();
        gone = GetFileAttributesW(system->full.c_str()) == INVALID_FILE_ATTRIBUTES;
        return gone ? 0 : fail(error);
    }

    auto waited = WaitForSingleObject(system->event, milliseconds < 0 ? INFINITE : static_cast<DWORD>(milliseconds));
    if (waited == WAIT_TIMEOUT)
        return 0;

    DWORD count = 0;
    system->pending = false;
    if (!GetOverlappedResult(system->directory, &system->overlapped, &count, FALSE))
    {
        auto error = GetLastError();
        // the thread that had begun to read has ended: the next read goes on
        if (error == ERROR_OPERATION_ABORTED)
            return 0;
        if (error == ERROR_NOTIFY_ENUM_DIR)
        {
            lost = true;
            return 1;
        }

        gone = GetFileAttributesW(system->full.c_str()) == INVALID_FILE_ATTRIBUTES;
        return gone ? 0 : fail(std::error_code(static_cast<int>(error), std::system_category()));
    }

    if (count == 0)
    {
        lost = true;
        return 1;
    }

    int result = 0;
    for (auto at = system->buffer;;)
    {
        auto info = reinterpret_cast<const FILE_NOTIFY_INFORMATION *>(at);
        std::wstring name(info->FileName, info->FileNameLength / sizeof(wchar_t));
        // a program that uses the short name of a file, PROGRA~1, makes this one short too
        if (name.find(L'~') != std::wstring::npos)
        {
            auto whole = long_path(system->full + name);
            if (whole.compare(0, system->full.size(), system->full) == 0)
                name = whole.substr(system->full.size());
        }

        // a directory changes with what is in it, which is told of by itself
        bool told = true;
        if (info->Action == FILE_ACTION_MODIFIED)
        {
            auto attributes = GetFileAttributesW((system->full + name).c_str());
            told = attributes == INVALID_FILE_ATTRIBUTES || (attributes & FILE_ATTRIBUTE_DIRECTORY) == 0;
        }

        auto relative = narrow(name.c_str(), static_cast<int>(name.size()));
        std::replace(relative.begin(), relative.end(), '\\', '/');
        if (told && add(relative))
            result = 1;
        if (info->NextEntryOffset == 0)
            break;
        at += info->NextEntryOffset;
    }

    // at once, as the system keeps what happens until the next read only up to a limit
    system->read(recursive);
    return result;
}

#elif defined(__EMSCRIPTEN__) || defined(__wasm__)

struct Watcher::System
{
};

int Watcher::start()
{
    return fail(std::errc::function_not_supported);
}

int Watcher::collect(int)
{
    return fail(std::errc::function_not_supported);
}

#else

#include <cerrno>
#include <dirent.h>
#include <map>
#include <poll.h>
#include <sys/inotify.h>
#include <sys/stat.h>
#include <unistd.h>

struct Watcher::System
{
    int fd = -1;
    int root = -1;
    // the directory of each watch, relative; "" for the watched one
    std::map<int, std::string> directories;

    ~System()
    {
        if (fd >= 0)
            close(fd);
    }

    // what is watched of the directory and of all below it is over: it was moved away
    void forget(const std::string &relative)
    {
        for (auto it = directories.begin(); it != directories.end();)
        {
            auto &path = it->second;
            if (path == relative || path.compare(0, relative.size() + 1, relative + "/") == 0)
            {
                inotify_rm_watch(fd, it->first);
                it = directories.erase(it);
            }
            else
            {
                ++it;
            }
        }
    }

    // Watches the directory, and with `recursive` those below it; inotify has no such thing itself. With `tells`, what is in
    // it by now is a change: it may have come before the watch. 0, or the error.
    int watch(Watcher &watcher, const std::string &relative, bool tells)
    {
        auto full = relative.empty() ? watcher.path : watcher.path + "/" + relative;
        uint32_t what = IN_CREATE | IN_DELETE | IN_MODIFY | IN_ATTRIB | IN_MOVED_FROM | IN_MOVED_TO | IN_ONLYDIR;
        what |= relative.empty() ? IN_DELETE_SELF : IN_DONT_FOLLOW;
        auto wd = inotify_add_watch(fd, full.c_str(), what);
        if (wd < 0)
            return errno;
        directories[wd] = relative;
        if (relative.empty())
            root = wd;
        if (!watcher.recursive)
            return 0;

        auto directory = opendir(full.c_str());
        if (directory == nullptr)
            // one that may be watched and not read
            return errno == EACCES ? 0 : errno;

        std::vector<std::string> below;
        while (auto entry = readdir(directory))
        {
            std::string name = entry->d_name;
            if (name == "." || name == "..")
                continue;

            auto path = relative.empty() ? name : relative + "/" + name;
            if (watcher.ignores(path))
                continue;
            if (tells)
                watcher.add(path);

            bool isDirectory = entry->d_type == DT_DIR;
            struct stat status;
            // some file systems do not say
            if (entry->d_type == DT_UNKNOWN)
                isDirectory = lstat((full + "/" + name).c_str(), &status) == 0 && S_ISDIR(status.st_mode);
            if (isDirectory)
                below.push_back(path);
        }

        closedir(directory);
        for (auto &path : below)
        {
            auto error = watch(watcher, path, tells);
            // gone by now, or not for this user: not an error of the whole
            if (error != 0 && error != ENOENT && error != ENOTDIR && error != EACCES)
                return error;
        }

        return 0;
    }
};

static std::error_code error_of(int error)
{
    return std::error_code(error, std::generic_category());
}

int Watcher::start()
{
    system.reset(new System());
    system->fd = inotify_init1(IN_NONBLOCK | IN_CLOEXEC);
    if (system->fd < 0)
        return fail(error_of(errno));
    auto error = system->watch(*this, "", false);
    return error == 0 ? 0 : fail(error_of(error));
}

int Watcher::collect(int milliseconds)
{
    pollfd waits = {system->fd, POLLIN, 0};
    if (poll(&waits, 1, milliseconds) < 0)
        return errno == EINTR ? 0 : fail(error_of(errno));

    int result = 0;
    alignas(inotify_event) char buffer[65536];
    ssize_t count;
    while ((count = read(system->fd, buffer, sizeof(buffer))) > 0)
    {
        for (auto at = buffer; at < buffer + count;)
        {
            auto event = reinterpret_cast<const inotify_event *>(at);
            at += sizeof(inotify_event) + event->len;
            if ((event->mask & IN_Q_OVERFLOW) != 0)
            {
                lost = true;
                result = 1;
                // directories may have come that were not told of
                auto error = system->watch(*this, "", false);
                if (error != 0 && error != ENOENT)
                    return fail(error_of(error));
                continue;
            }

            auto found = system->directories.find(event->wd);
            if (found == system->directories.end())
                continue;
            if ((event->mask & (IN_IGNORED | IN_DELETE_SELF)) != 0)
            {
                gone = gone || event->wd == system->root;
                if ((event->mask & IN_IGNORED) != 0)
                    system->directories.erase(found);
                continue;
            }

            bool isDirectory = (event->mask & IN_ISDIR) != 0;
            // of a directory only that it comes and goes
            if (event->len == 0 || (isDirectory && (event->mask & (IN_MODIFY | IN_ATTRIB)) != 0))
                continue;

            auto relative = found->second.empty() ? std::string(event->name) : found->second + "/" + event->name;
            if (!add(relative))
                continue;
            result = 1;
            if (!isDirectory || !recursive)
                continue;
            if ((event->mask & IN_MOVED_FROM) != 0)
                system->forget(relative);
            if ((event->mask & (IN_CREATE | IN_MOVED_TO)) != 0)
            {
                auto error = system->watch(*this, relative, true);
                if (error != 0 && error != ENOENT && error != ENOTDIR && error != EACCES)
                    return fail(error_of(error));
            }
        }
    }

    return result;
}

#endif

Watcher::Watcher() = default;
Watcher::~Watcher() = default;

extern "C" TSLANG_EXPORT Watcher *tslang_watch_new(const char *path, int recursive)
{
    auto watcher = new Watcher();
    watcher->path = path == nullptr ? "" : path;
    watcher->recursive = recursive != 0;
    return watcher;
}

extern "C" TSLANG_EXPORT void tslang_watch_ignore(Watcher *watcher, const char *name)
{
    watcher->ignored.push_back(name == nullptr ? "" : name);
}

// 0, or -2 when it is not watched: the message is then the handle's text
extern "C" TSLANG_EXPORT int tslang_watch_start(Watcher *watcher)
{
    return watcher->start();
}

// How many paths have changed: 0 when there is none within `timeout` milliseconds, below 0 for ever; -2 for an error.
extern "C" TSLANG_EXPORT int tslang_watch_wait(Watcher *watcher, int timeout)
{
    return watcher->wait(timeout);
}

// makes one of the paths the handle's text, and gives its length; -1 leaves the text as it is
extern "C" TSLANG_EXPORT int tslang_watch_text(Watcher *watcher, int entry)
{
    if (entry >= 0)
        watcher->text = watcher->entries[static_cast<size_t>(entry)];
    return static_cast<int>(watcher->text.size());
}

extern "C" TSLANG_EXPORT void tslang_watch_copy_to(Watcher *watcher, char *buffer, int count)
{
    watcher->text.copy(buffer, static_cast<size_t>(count));
}

extern "C" TSLANG_EXPORT void tslang_watch_free(Watcher *watcher)
{
    delete watcher;
}
