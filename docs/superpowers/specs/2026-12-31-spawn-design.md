# child_process.spawn

**Status:** approved 2026-12-31.

## Why

`spawnSync` returns when the program has ended. A server under test, a long build whose output is wanted as it comes, or a tool
that answers line by line needs to be talked to while it runs.

## What

```ts
interface SpawnOptions { cwd?: string; env?: [string, string][]; timeout?: number; stdio?: string; stderr?: string; }
namespace child_process {
    function spawn(command: string, args?: string[], options?: SpawnOptions): ChildProcess;
    class ChildProcess {
        pid: int; running: boolean; status: int; signal: string; timedOut: boolean; stdoutEnded: boolean; stderrEnded: boolean;
        writeText(text: string): void; write(bytes: Uint8Array): void; closeStdin(): void;
        readLine(timeout?: number): string | undefined;      read(timeout?: number): Uint8Array | undefined;
        readErrorLine(timeout?: number): string | undefined; readError(timeout?: number): Uint8Array | undefined;
        wait(timeout?: number): boolean; kill(signal?: string): boolean; close(): void;   // and `using`
    }
}
```

- Each call blocks. While one waits, for whatever it waits, the program's other output is taken into memory for a later read, so no
  full pipe stops either side.
- A read gives `undefined` at the end and when its time is up; `stdoutEnded` tells which.
- `timeout` of the options is for the whole run: the program is killed by the first call after it.
- `wait` closes stdin first, or a program that reads it to the end would never end. It is over when the program has ended; what the
  program has written can still be read.
- `close`, and so `using`, kills a program that still runs.
- `stderr`: `"pipe"`, `"inherit"`, or `"stdout"` for both in one stream. Without it, as `stdio` says.

## Approaches

1. **An object to write to and to read from** (picked). It shares the native part with `spawnSync`, and works in every memory model.
2. Events, as in Node: they need an event loop, which the library has none of for this.
3. Callbacks from a thread behind it: a thread for each program, and `own` refuses closures that capture.

## My calls

- `status` is -1 while the program runs, and when it was killed, as with `spawnSync`.
- Bytes the program does not take are an error, `EPIPE`; `spawnSync` passes over them, as its input is only an offer.
- `kill` takes a signal's name. On Windows each ends the program at once.
- On Linux the end of a program whose pipes are open is looked for in turns, 20 ms apart at most.
- An object is for one thread. On Windows a read under way is cancelled when its thread ends.
- `start`, `serve` and `terminate` in `wrappers/process.cpp` are what both share; `spawnSync` is `serve` until all has ended.

## Size

Windows, release: a program that starts none is as large as before; one with `spawnSync` is 2 KB larger, as it shares the loop; and
one with `spawn` is as large as one with `spawnSync`, or 3 KB larger under own.
