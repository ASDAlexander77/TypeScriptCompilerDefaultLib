# spawnSync Implementation Plan

**Goal:** run another program, wait for it, and have its status and output.

**Spec:** `docs/superpowers/specs/2026-12-30-spawn-sync-design.md`

**Architecture:** `src/wrappers/process.cpp` starts the program and serves its pipes from the calling thread: overlapped
named pipes on Windows, `fork`/`execve` and `poll` elsewhere. `lib.generics.ts` puts the API over a handle.

## Constraints

- Generic by a default type parameter, as the rest of `lib.generics.ts`; gc, rc, none and own.
- Between `fork` and `execve` only async-signal-safe calls. No handle or descriptor reaches a program it is not meant for,
  with several threads starting programs.
- A test that prints "Error" fails.

## Tasks

- [x] **1. Tests:** `tests/spawn_sync.ts`, `tests/spawn_sync_timeout.ts`, `tests/spawn_sync_threads.ts`, with
  `scripts/spawn_test_child.py` as the program they run.
- [x] **2. Shared text:** `widen`, `narrow` and the error words of `os.cpp` move to `src/wrappers/os_text.h`; `fs` and
  `process` tests stay green.
- [x] **3. Native:** `process.cpp`, its declarations in `lib.native.d.ts`, every build script.
- [x] **4. Library:** `SpawnSyncOptions`, `SpawnSyncResult`, `child_process.spawnSync`.
- [x] **5. Docs:** `docs/process-fs.md`, `README.md`.

## Review focus, each with a test

- Arguments: empty, spaces, quotes, trailing backslashes, `%PATH%`, `*`, UTF-8.
- 4 MB in and out at once; a program that does not read its input; one that closes its output and goes on.
- A program left behind that holds the pipes, with a timeout.
- Bytes with a 0 in them, both ways.
- A `.cmd` by its name, by its path, and with a dot after it.
