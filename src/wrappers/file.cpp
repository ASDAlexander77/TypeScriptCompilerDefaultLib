// fs.File (src/generics/lib.generics.ts): a file that stays open, read and written in parts. See docs/process-fs.md.
//
// tslang_file_open always gives a handle, which holds the file or the message of the error; tslang_file_free ends it.
// A call that fails gives a negative number and leaves its message as the handle's text, which is copied out, as a line is.
//
// The handle keeps the position, and each read and write says where: the system's own position is used only for what has
// none, as a pipe or a terminal.

// positions past 2 GB on 32-bit systems too
#ifndef _FILE_OFFSET_BITS
#define _FILE_OFFSET_BITS 64
#endif

#include "os_text.h"

#include <algorithm>
#include <cerrno>
#include <climits>
#include <cstdint>
#include <cstring>
#include <memory>
#include <string>
#include <string_view>
#include <system_error>

#ifndef _WIN32
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>
#endif

#include "tslang_export.h"

namespace
{

const int CHUNK = 65536;

#ifdef _WIN32
using Native = HANDLE;
const Native NONE = INVALID_HANDLE_VALUE;

std::error_code last_error()
{
    return std::error_code(static_cast<int>(GetLastError()), std::system_category());
}
#else
using Native = int;
const Native NONE = -1;
static_assert(sizeof(off_t) == 8, "positions past 2 GB");

std::error_code last_error()
{
    return std::error_code(errno, std::generic_category());
}
#endif

struct File
{
    Native native = NONE;
    std::string path;
    bool readable = false;
    bool writable = false;
    bool append = false;
    // false for a pipe or a terminal: read and written in order
    bool seekable = true;
    // where the next read or write starts; what is left in `buffer` is what the file has from here on
    int64_t position = 0;

    // for lines only
    std::unique_ptr<char[]> buffer;
    int from = 0;
    int to = 0;

    // the last line or the last error: in `buffer`, or in `kept`
    std::string_view text;
    std::string kept;

    int fail(const std::error_code &ec, const char *op)
    {
        kept = error_message(ec, op, path.c_str());
        text = kept;
        return -2;
    }

    int fail(std::errc error, const char *op)
    {
        return fail(std::make_error_code(error), op);
    }

    // One read at `at`: how many bytes, 0 at the end, -1 for an error, which is then last_error()
    int read_some(char *bytes, int count, int64_t at)
    {
#ifdef _WIN32
        OVERLAPPED place = {};
        place.Offset = static_cast<DWORD>(at);
        place.OffsetHigh = static_cast<DWORD>(at >> 32);
        DWORD got = 0;
        if (ReadFile(native, bytes, static_cast<DWORD>(count), &got, seekable ? &place : nullptr))
        {
            return static_cast<int>(got);
        }

        const auto error = GetLastError();
        return error == ERROR_HANDLE_EOF || error == ERROR_BROKEN_PIPE ? 0 : -1;
#else
        for (;;)
        {
            const auto length = static_cast<size_t>(count);
            const auto got = seekable ? pread(native, bytes, length, static_cast<off_t>(at)) : ::read(native, bytes, length);
            if (got >= 0 || errno != EINTR)
            {
                return static_cast<int>(got);
            }
        }
#endif
    }

    int write_some(const char *bytes, int count, int64_t at)
    {
#ifdef _WIN32
        // all ones: at the end, wherever that is by then
        OVERLAPPED place = {};
        place.Offset = append ? 0xFFFFFFFF : static_cast<DWORD>(at);
        place.OffsetHigh = append ? 0xFFFFFFFF : static_cast<DWORD>(at >> 32);
        DWORD put = 0;
        return WriteFile(native, bytes, static_cast<DWORD>(count), &put, seekable ? &place : nullptr) ? static_cast<int>(put) : -1;
#else
        for (;;)
        {
            const auto length = static_cast<size_t>(count);
            const auto put =
                seekable && !append ? pwrite(native, bytes, length, static_cast<off_t>(at)) : ::write(native, bytes, length);
            if (put >= 0 || errno != EINTR)
            {
                return static_cast<int>(put);
            }
        }
#endif
    }

    // the file may have changed, or another part of it is wanted; what came from a pipe is only here
    void drop_buffer()
    {
        if (seekable)
        {
            from = to = 0;
        }
    }
};

// `r`, `w` or `a`, then `+` and `x` at most once each, and `x` not with `r`
bool parse_flags(const char *flags, bool &plus, bool &exclusive)
{
    if (flags == nullptr || (*flags != 'r' && *flags != 'w' && *flags != 'a'))
    {
        return false;
    }

    for (auto c = flags + 1; *c != 0; c++)
    {
        auto &flag = *c == '+' ? plus : exclusive;
        if ((*c != '+' && *c != 'x') || flag)
        {
            return false;
        }

        flag = true;
    }

    return !(exclusive && *flags == 'r');
}

void open_file(File &f, const char *flags)
{
    bool plus = false;
    bool exclusive = false;
    if (!parse_flags(flags, plus, exclusive))
    {
        f.fail(std::errc::invalid_argument, (std::string("open as '") + (flags == nullptr ? "" : flags) + "'").c_str());
        return;
    }

    f.readable = plus || *flags == 'r';
    f.writable = plus || *flags != 'r';
    f.append = *flags == 'a';

#ifdef _WIN32
    const auto wide = widen(f.path.c_str());
    const DWORD access = (f.readable ? GENERIC_READ : 0) | (f.writable ? GENERIC_WRITE : 0);
    const DWORD how = *flags == 'r' ? OPEN_EXISTING : exclusive ? CREATE_NEW : f.append ? OPEN_ALWAYS : CREATE_ALWAYS;
    f.native = CreateFileW(wide.c_str(), access, FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE, nullptr, how,
                           FILE_ATTRIBUTE_NORMAL, nullptr);
    if (f.native == NONE)
    {
        const auto error = last_error();
        const auto attributes = GetFileAttributesW(wide.c_str());
        const bool directory = attributes != INVALID_FILE_ATTRIBUTES && (attributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
        f.fail(directory && !exclusive ? std::make_error_code(std::errc::is_a_directory) : error, "open");
        return;
    }

    f.seekable = GetFileType(f.native) == FILE_TYPE_DISK;
#else
    const int access = f.readable ? (f.writable ? O_RDWR : O_RDONLY) : O_WRONLY;
    const int how = *flags == 'r' ? 0 : O_CREAT | (f.append ? O_APPEND : O_TRUNC) | (exclusive ? O_EXCL : 0);
    do
    {
        f.native = ::open(f.path.c_str(), access | how | O_CLOEXEC, 0666);
    } while (f.native == NONE && errno == EINTR);

    if (f.native == NONE)
    {
        f.fail(last_error(), "open");
        return;
    }

    // one opens to be read, and only the read fails
    struct stat info;
    if (fstat(f.native, &info) == 0 && S_ISDIR(info.st_mode))
    {
        ::close(f.native);
        f.native = NONE;
        f.fail(std::errc::is_a_directory, "open");
        return;
    }

    f.seekable = lseek(f.native, 0, SEEK_CUR) != -1;
#endif
}

// a number that is a position: whole, not negative, and exact
bool is_position(double at)
{
    return at >= 0 && at <= 9007199254740991.0 && at == static_cast<double>(static_cast<int64_t>(at));
}

} // namespace

extern "C" TSLANG_EXPORT void *tslang_file_open(const char *path, const char *flags)
{
    auto f = new File();
    f->path = path == nullptr ? "" : path;
    open_file(*f, flags);
    return f;
}

extern "C" TSLANG_EXPORT int tslang_file_is_open(void *file)
{
    return static_cast<File *>(file)->native != NONE ? 1 : 0;
}

// Fills `bytes` unless the file ends first, from the file's position, which moves, or with `given` from `at`, and it
// does not. How many bytes, or -2.
extern "C" TSLANG_EXPORT int tslang_file_read(void *file, char *bytes, int count, int given, double at)
{
    auto &f = *static_cast<File *>(file);
    if (!f.readable)
    {
        return f.fail(std::errc::bad_file_descriptor, "read");
    }

    if (given && !(f.seekable && is_position(at)))
    {
        return f.fail(f.seekable ? std::errc::invalid_argument : std::errc::invalid_seek, "read");
    }

    int done = 0;
    if (!given)
    {
        f.drop_buffer();
        // a pipe's, taken with a line before
        done = std::min(count, f.to - f.from);
        if (done > 0)
        {
            memcpy(bytes, f.buffer.get() + f.from, static_cast<size_t>(done));
            f.from += done;
        }
    }

    const int64_t start = given ? static_cast<int64_t>(at) : f.position;
    while (done < count)
    {
        const int got = f.read_some(bytes + done, count - done, start + done);
        if (got < 0 && done == 0)
        {
            return f.fail(last_error(), "read");
        }

        if (got <= 0)
        {
            // an error after some bytes is the next call's
            break;
        }

        done += got;
    }

    if (!given)
    {
        f.position += done;
    }

    return done;
}

// Writes all of it, or gives -2. In append mode at the end, and the position stays where it is.
extern "C" TSLANG_EXPORT int tslang_file_write(void *file, const char *bytes, int count, int given, double at)
{
    auto &f = *static_cast<File *>(file);
    if (!f.writable)
    {
        return f.fail(std::errc::bad_file_descriptor, "write");
    }

    if (given && !(f.seekable && !f.append && is_position(at)))
    {
        return f.fail(f.seekable ? std::errc::invalid_argument : std::errc::invalid_seek, "write");
    }

    f.drop_buffer();
    const int64_t start = given ? static_cast<int64_t>(at) : f.position;
    int done = 0;
    int status = 0;
    while (done < count && status == 0)
    {
        const int put = f.write_some(bytes + done, count - done, start + done);
        if (put > 0)
        {
            done += put;
        }
        else
        {
            status = put < 0 ? f.fail(last_error(), "write") : f.fail(std::errc::no_space_on_device, "write");
        }
    }

    if (!given && !f.append)
    {
        f.position += done;
    }

    return status;
}

// The next line, without its "\n" or "\r\n", becomes the text: its length, -1 at the end, or -2.
extern "C" TSLANG_EXPORT int tslang_file_read_line(void *file)
{
    auto &f = *static_cast<File *>(file);
    if (!f.readable)
    {
        return f.fail(std::errc::bad_file_descriptor, "read");
    }

    if (!f.buffer)
    {
        f.buffer.reset(new char[CHUNK]);
    }

    const int64_t start = f.position;
    f.kept.clear();
    for (;;)
    {
        if (f.from == f.to)
        {
            const int got = f.read_some(f.buffer.get(), CHUNK, f.position);
            f.from = 0;
            f.to = std::max(got, 0);
            if (got < 0)
            {
                const auto error = last_error();
                f.position = f.seekable ? start : f.position;
                return f.fail(error, "read");
            }

            if (got == 0)
            {
                // a last line without a line break, or the end
                f.text = f.kept;
                return f.kept.empty() ? -1 : static_cast<int>(f.kept.size());
            }
        }

        const auto begin = f.buffer.get() + f.from;
        const auto left = static_cast<size_t>(f.to - f.from);
        const auto end = static_cast<const char *>(memchr(begin, '\n', left));
        const auto length = end == nullptr ? left : static_cast<size_t>(end - begin);
        if (f.kept.size() + length > static_cast<size_t>(INT_MAX - 1))
        {
            // the program's string has one byte more; the position is the line's again
            f.position = f.seekable ? start : f.position;
            f.drop_buffer();
            return f.fail(std::errc::file_too_large, "read");
        }

        const auto taken = static_cast<int>(length) + (end == nullptr ? 0 : 1);
        f.from += taken;
        f.position += taken;
        f.text = std::string_view(begin, length);
        if (end == nullptr || !f.kept.empty())
        {
            f.kept.append(begin, length);
            f.text = f.kept;
        }

        if (end != nullptr)
        {
            if (!f.text.empty() && f.text.back() == '\r')
            {
                f.text.remove_suffix(1);
            }

            return static_cast<int>(f.text.size());
        }
    }
}

extern "C" TSLANG_EXPORT double tslang_file_position(void *file)
{
    return static_cast<double>(static_cast<File *>(file)->position);
}

extern "C" TSLANG_EXPORT int tslang_file_set_position(void *file, double at)
{
    auto &f = *static_cast<File *>(file);
    if (!f.seekable || !is_position(at))
    {
        return f.fail(f.seekable ? std::errc::invalid_argument : std::errc::invalid_seek, "seek");
    }

    f.drop_buffer();
    f.position = static_cast<int64_t>(at);
    return 0;
}

// in bytes, 0 for a pipe or a terminal; -2 for an error
extern "C" TSLANG_EXPORT double tslang_file_size(void *file)
{
    auto &f = *static_cast<File *>(file);
    if (!f.seekable)
    {
        return 0;
    }

#ifdef _WIN32
    LARGE_INTEGER size;
    if (GetFileSizeEx(f.native, &size))
    {
        return static_cast<double>(size.QuadPart);
    }
#else
    struct stat info;
    if (fstat(f.native, &info) == 0)
    {
        return static_cast<double>(info.st_size);
    }
#endif

    return f.fail(last_error(), "fstat");
}

// cuts the file, or makes it longer with zeros; the position stays
extern "C" TSLANG_EXPORT int tslang_file_truncate(void *file, double length)
{
    auto &f = *static_cast<File *>(file);
    if (!f.writable)
    {
        return f.fail(std::errc::bad_file_descriptor, "ftruncate");
    }

    if (!f.seekable || !is_position(length))
    {
        return f.fail(std::errc::invalid_argument, "ftruncate");
    }

    f.drop_buffer();
#ifdef _WIN32
    FILE_END_OF_FILE_INFO info;
    info.EndOfFile.QuadPart = static_cast<LONGLONG>(length);
    const bool done = SetFileInformationByHandle(f.native, FileEndOfFileInfo, &info, sizeof(info)) != 0;
#else
    const bool done = ftruncate(f.native, static_cast<off_t>(length)) == 0;
#endif
    return done ? 0 : f.fail(last_error(), "ftruncate");
}

// until what was written is on the disk; nothing to do for a file that is only read
extern "C" TSLANG_EXPORT int tslang_file_sync(void *file)
{
    auto &f = *static_cast<File *>(file);
    if (!f.writable || !f.seekable)
    {
        return 0;
    }

#ifdef _WIN32
    const bool done = FlushFileBuffers(f.native) != 0;
#else
    // EINVAL: a device that has nothing to sync, as /dev/null
    const bool done = fsync(f.native) == 0 || errno == EINVAL;
#endif
    return done ? 0 : f.fail(last_error(), "fsync");
}

// The file is closed after this, whatever it gives: 0, or -2 for what the system could not write.
extern "C" TSLANG_EXPORT int tslang_file_close(void *file)
{
    auto &f = *static_cast<File *>(file);
    const auto native = f.native;
    f.native = NONE;
#ifdef _WIN32
    const bool done = CloseHandle(native) != 0;
#else
    // not again after EINTR: it is closed then, and the number may be another file's
    const bool done = ::close(native) == 0 || errno == EINTR;
#endif
    return done ? 0 : f.fail(last_error(), "close");
}

extern "C" TSLANG_EXPORT int tslang_file_text_length(void *file)
{
    return static_cast<int>(static_cast<File *>(file)->text.size());
}

extern "C" TSLANG_EXPORT void tslang_file_text_copy_to(void *file, char *buffer, int count)
{
    const auto text = static_cast<File *>(file)->text;
    memcpy(buffer, text.data(), std::min(text.size(), static_cast<size_t>(count)));
}

extern "C" TSLANG_EXPORT void tslang_file_free(void *file)
{
    delete static_cast<File *>(file);
}
