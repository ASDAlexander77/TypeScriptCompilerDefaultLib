# child_process.spawnSync

**Status:** approved 2026-12-30.

## Why

A program can read files, arguments and the environment, and cannot run another program, which build scripts and
command-line tools need.

## What

```ts
interface SpawnSyncOptions { cwd?: string; env?: [string, string][]; input?: string; timeout?: number; stdio?: string; }
namespace child_process {
    function spawnSync(command: string, args?: string[], options?: SpawnSyncOptions, input?: Uint8Array): SpawnSyncResult;
}
class SpawnSyncResult { status: int; signal: string; timedOut: boolean;
    stdout(): string; stderr(): string; stdoutBytes(): Uint8Array; stderrBytes(): Uint8Array; }
```

- No shell: each argument reaches the program as it is given.
- What keeps the program from starting is thrown, in `fs`'s words: `ENOENT: no such file or directory, spawn 'x'`; a `cwd`
  that is not there, `... chdir 'dir'`. A status that is not 0 is not thrown.
- `timeout`: the program is killed, `timedOut` is true, `status` -1, and the output so far is kept. What the program itself
  started may go on.
- `stdio: "inherit"`: the program has this one's stdin, stdout and stderr, and nothing is captured. Given input still goes
  to its stdin. Otherwise its stdin is empty.
- stdin, stdout and stderr are served at the same time, so no full pipe stops either side. Any thread may call it.
- Windows: `.cmd` and `.bat` are refused, as `cmd` reads their arguments by rules of its own, and an argument could run
  another command. The current directory is not searched.
- WebAssembly: `ENOSYS`.

## Approaches

1. **A program and its arguments** (picked). Nothing to quote, the same on every system.
2. One command string, as `system()`: shorter, but quoted differently by each shell, and open to command injection.
3. Output while the program runs: of use for long jobs, a much larger API. It can come later; `inherit` shows a build.

## My calls

- `env` is the whole environment, as in Node; of a name given twice the last counts. Windows gets `SYSTEMROOT` too when it
  is missing, as many programs do not start without it.
- A name without a separator is looked up in the `PATH` of `env`, or of this process when `env` has none. A relative path is
  relative to `cwd`.
- The call ends when the program has ended and its stdout and stderr are closed, as in Node: a program it left running
  with them keeps the call waiting, until the timeout.
- `input` and bytes together, an unknown `stdio`, a name in `env` that is empty or has an `=`: a `TypeError`.
- Linux: a process that ignores `SIGCHLD` stops doing so, or no status could be had. The collector's signals are not
  blocked around `fork`, which waits for a collection under way.
- A signal: `status` -1 and `signal` its name. 2 GB or more of output: `EFBIG`, and the program is killed.
