// The async runtime - MLIR's API, mlirAsyncRuntime*, that a program's async functions and awaits are lowered
// to - for a program whose async tasks run on the thread that started them: Emscripten (GitHub #1144). Built into the
// default library for wasm32-pc-emscripten only; every other target links TypeScriptAsyncRuntime, whose
// tasks run on a thread pool (TypeScriptCompiler: tslang/lib/AsyncRuntimeCommon.inc), and
// wasm32-unknown-unknown takes the same functions from its JavaScript host
// (TypeScriptCompiler: tslang/test/wasm/host.mjs), whose behaviour this file follows.
//
// A task - mlirAsyncRuntimeExecute, a coroutine's resume - goes on a queue. A blocking await runs the
// queue until what it awaits is ready. When a token, value or group becomes ready its awaiters run right
// there, as natively. tslang makes each `await` a task that the same function then awaits, so the queue is
// empty again by the time an await returns, and no task outlives main; what a caller of this API in C
// leaves on it runs at exit, where the C library runs atexit handlers (a standalone program; an em++
// program with -sEXIT_RUNTIME).
//
// Linked with `em++ -pthread` a program has threads (Thread.spawn, Worker): each thread has a queue of its
// own, so an async function called on a thread runs on that thread, and its tokens and values - whose
// counts are not atomic - stay there. Awaiting on one thread what another one completes is not supported.

#include <atomic>
#include <cstddef>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <deque>
#include <functional>
#include <vector>

namespace
{

using CoroHandle = void *;
using CoroResume = void (*)(void *);

struct Object
{
    explicit Object(int64_t refs) : refs(refs)
    {
    }

    virtual ~Object() = default;

    int64_t refs;
    // available or error
    bool ready = false;
    bool error = false;
    std::vector<std::function<void()>> awaiters;
};

// created with a reference for the caller of the async function and one for the task that completes it
struct Token : Object
{
    Token() : Object(2)
    {
    }
};

struct Value : Object
{
    explicit Value(int64_t size) : Object(2), storage(size > 0 ? static_cast<size_t>(size) : 1)
    {
    }

    std::vector<std::byte> storage;
};

struct Group : Object
{
    explicit Group(int64_t size) : Object(1), pending(size)
    {
    }

    int64_t pending;
    int64_t errors = 0;
    int64_t rank = 0;
};

std::deque<std::function<void()>> &tasks()
{
    // each thread its own (see the top of the file)
    thread_local std::deque<std::function<void()>> queue;
    return queue;
}

void dropRef(Object *object, int64_t count)
{
    object->refs -= count;
    if (object->refs <= 0)
    {
        delete object;
    }
}

// available or error: its awaiters run, and the reference kept for the task that completes it goes
void complete(Object *object, bool error)
{
    object->ready = true;
    object->error = error;
    auto awaiters = std::move(object->awaiters);
    object->awaiters.clear();
    for (auto &awaiter : awaiters)
    {
        awaiter();
    }

    dropRef(object, 1);
}

void runTask()
{
    auto task = std::move(tasks().front());
    tasks().pop_front();
    task();
}

void runAll()
{
    while (!tasks().empty())
    {
        runTask();
    }
}

// Runs tasks until `isReady`. With nothing left to run, what is awaited can never be ready: the program
// would wait forever, which on one thread is a hang, so it stops instead.
template <typename IsReady> void awaitReady(IsReady isReady)
{
    while (!isReady())
    {
        if (tasks().empty())
        {
            fputs("async runtime: an await nothing will complete (no task left to run)\n", stderr);
            abort();
        }

        runTask();
    }
}

void awaitAndExecute(Object *object, bool isReady, CoroHandle handle, CoroResume resume)
{
    if (isReady)
    {
        resume(handle);
    }
    else
    {
        object->awaiters.emplace_back([handle, resume]() { resume(handle); });
    }
}

} // namespace

namespace
{

void runAllAtExit()
{
    runAll();
}

void schedule(std::function<void()> task)
{
    // once for the program, whichever thread schedules first; at exit it runs the exiting thread's queue
    static std::atomic<bool> atExitRegistered{false};
    if (!atExitRegistered.exchange(true))
    {
        atexit(runAllAtExit);
    }

    tasks().push_back(std::move(task));
}

} // namespace

extern "C"
{

void mlirAsyncRuntimeAddRef(void *object, int64_t count)
{
    static_cast<Object *>(object)->refs += count;
}

void mlirAsyncRuntimeDropRef(void *object, int64_t count)
{
    dropRef(static_cast<Object *>(object), count);
}

void *mlirAsyncRuntimeCreateToken()
{
    return static_cast<Object *>(new Token());
}

void *mlirAsyncRuntimeCreateValue(int64_t size)
{
    return static_cast<Object *>(new Value(size));
}

void *mlirAsyncRuntimeCreateGroup(int64_t size)
{
    return static_cast<Object *>(new Group(size));
}

int64_t mlirAsyncRuntimeAddTokenToGroup(void *tokenPtr, void *groupPtr)
{
    auto *token = static_cast<Token *>(static_cast<Object *>(tokenPtr));
    auto *group = static_cast<Group *>(static_cast<Object *>(groupPtr));
    auto rank = group->rank++;
    // the group's size grows with each token added (for-await's group is made empty)
    group->pending++;
    auto onTokenReady = [token, group]() {
        if (token->error)
        {
            group->errors++;
        }

        if (--group->pending == 0)
        {
            auto awaiters = std::move(group->awaiters);
            group->awaiters.clear();
            for (auto &awaiter : awaiters)
            {
                awaiter();
            }
        }
    };

    if (token->ready)
    {
        onTokenReady();
    }
    else
    {
        // the group lives until the token is ready
        group->refs++;
        token->awaiters.emplace_back([onTokenReady, group]() {
            onTokenReady();
            dropRef(group, 1);
        });
    }

    return rank;
}

void mlirAsyncRuntimeEmplaceToken(void *token)
{
    complete(static_cast<Object *>(token), false);
}

void mlirAsyncRuntimeEmplaceValue(void *value)
{
    complete(static_cast<Object *>(value), false);
}

void mlirAsyncRuntimeSetTokenError(void *token)
{
    complete(static_cast<Object *>(token), true);
}

void mlirAsyncRuntimeSetValueError(void *value)
{
    complete(static_cast<Object *>(value), true);
}

bool mlirAsyncRuntimeIsTokenError(void *token)
{
    return static_cast<Object *>(token)->error;
}

bool mlirAsyncRuntimeIsValueError(void *value)
{
    return static_cast<Object *>(value)->error;
}

bool mlirAsyncRuntimeIsGroupError(void *group)
{
    return static_cast<Group *>(static_cast<Object *>(group))->errors > 0;
}

void mlirAsyncRuntimeAwaitToken(void *tokenPtr)
{
    auto *token = static_cast<Object *>(tokenPtr);
    awaitReady([token]() { return token->ready; });
}

void mlirAsyncRuntimeAwaitValue(void *valuePtr)
{
    auto *value = static_cast<Object *>(valuePtr);
    awaitReady([value]() { return value->ready; });
}

void mlirAsyncRuntimeAwaitAllInGroup(void *groupPtr)
{
    auto *group = static_cast<Group *>(static_cast<Object *>(groupPtr));
    awaitReady([group]() { return group->pending == 0; });
}

int8_t *mlirAsyncRuntimeGetValueStorage(void *value)
{
    return reinterpret_cast<int8_t *>(static_cast<Value *>(static_cast<Object *>(value))->storage.data());
}

void mlirAsyncRuntimeExecute(CoroHandle handle, CoroResume resume)
{
    schedule([handle, resume]() { resume(handle); });
}

void mlirAsyncRuntimeAwaitTokenAndExecute(void *tokenPtr, CoroHandle handle, CoroResume resume)
{
    auto *token = static_cast<Object *>(tokenPtr);
    awaitAndExecute(token, token->ready, handle, resume);
}

void mlirAsyncRuntimeAwaitValueAndExecute(void *valuePtr, CoroHandle handle, CoroResume resume)
{
    auto *value = static_cast<Object *>(valuePtr);
    awaitAndExecute(value, value->ready, handle, resume);
}

void mlirAsyncRuntimeAwaitAllInGroupAndExecute(void *groupPtr, CoroHandle handle, CoroResume resume)
{
    auto *group = static_cast<Group *>(static_cast<Object *>(groupPtr));
    awaitAndExecute(group, group->pending == 0, handle, resume);
}

// (the misspelling is MLIR's)
int64_t mlirAsyncRuntimGetNumWorkerThreads()
{
    return 1;
}

void mlirAsyncRuntimePrintCurrentThreadId()
{
    puts("Current thread id: 0");
}

} // extern "C"
