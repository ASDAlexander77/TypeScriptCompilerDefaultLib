# process.untilStopped

**Status:** approved 2026-12-31.

## Why

`http.Server`, `fs.watch`, `spawn` and `WebSocket` wait for as long as it takes, so Ctrl+C is how such a program ends. It ends
there and then: a temporary directory stays, a request is cut off, and nothing is written down.

## What

```ts
namespace process {
    function untilStopped(run: () => void): boolean;   // whether it was stopped
    function stopping(): boolean;                      // for a long calculation
}
class StopError extends Error { }
```

- Runs the function. When the user stops the program, the wait that its thread is in throws a `StopError`, which ends the function,
  and `untilStopped` gives `true`. Any other error goes on to the caller.
- A stop: Ctrl+C; SIGTERM and SIGHUP on Linux; Ctrl+Break and the window's end on Windows.
- A second one ends the program at once, as without `untilStopped`.
- Waits that end: `sleep`, `fs.watch`, `spawn`, `spawnSync`, `fetch`, `WebSocket`, `Worker.receive` and `dispatch`.
  `http.Server.run` returns, as after `close`.

## Approaches

1. **The wait throws** (picked): cleaning up is what `using` and `finally` do anyway, and a loop needs no check.
2. A callback, as in Node: there is no event loop to call it, and on a thread of its own it could close hardly anything, as most
   things here are for one thread.
3. Waits give an empty answer: that is what "the time is up" looks like already.

## My calls

- One wait is told, not each one after it: what cleans up may wait too.
- While `untilStopped` runs, its thread waits in steps of 50 ms and looks in between. One rule for sockets, handles, condition
  variables and WinHTTP, instead of a way to wake each. Without `untilStopped` nothing changes.
- `fetch` on Linux: within a second, which is how often libcurl asks.
- A handler of `http.Server` is not disturbed: its own waits go on, and its answer is still sent.
- `spawnSync`: the program has two seconds to end by itself, as Ctrl+C went to it as well; then it is ended. SIGTERM and SIGHUP
  are passed on to it.
- A second signal within 200 ms is taken for the first one: some tools that start programs pass on what the terminal has sent too.
- A signal that is ignored when the program starts, as under `nohup`, stays so.
- Only the thread that called it. Not `Thread.join`, `Worker.join` and `Atomics.wait`.
- Within another `untilStopped` it only runs the function: the outer one is stopped.
- WebAssembly: it runs the function, and nothing stops it.

## How the error is thrown

Each wait calls `tslang_stop_end_wait` when it is over. That calls the function which `untilStopped` gave it, and that one throws.

- `throw new StopError()` in each wait made a program that only sleeps 83 KB larger under gc: it had no use for errors before.
- A call of a function that is not known, from TypeScript, may free anything as far as `-mm=own` can tell, so what a caller had
  borrowed over a `sleep` was an error. A C function that is `@nodrops` is trusted, and this one frees nothing: it throws.

`StopError` is in the core, beside the other error classes: in the generics it was defined in the library and again in each
program that waits, which a debug build refused to link.

## Size

Release, compiled, on Windows, against main:

- a program that does not wait: not larger under gc, at most 0.5 KB under own;
- one that waits (`sleep`, `fetch`, `fs.watch`, `spawn`, `spawnSync`, `http.Server`, `Worker`): 0 to 1.5 KB larger.
