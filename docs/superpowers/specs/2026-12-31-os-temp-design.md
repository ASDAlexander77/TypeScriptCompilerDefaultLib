# os, and temporary folders

**Status:** approved 2026-12-31.

## Why

A tool or a test needs a folder of its own that is gone afterwards, and now and then the user's folder, the computer's name or how
many threads are worth starting. A program had to take these from environment variables that differ by system.

## What

```ts
namespace os {
    function homedir(): string; function tmpdir(): string; function hostname(): string;
    function availableParallelism(): int; function EOL(): string;
}
namespace fs {
    function mkdtempSync(prefix: string): string;                         // "build-" gives build-x7Kq2a
    function mkdtempDisposableSync(prefix: string): TemporaryDirectory;   // { path, remove() }, for `using`
}
```

Node's names and results; `EOL` is a function as `path.sep()` is.

## Approaches

1. **Node's names** (picked): known, and `mkdtempDisposableSync` fits `using`.
2. A `tempDirectory()` of our own that is always in `tmpdir()`: shorter, but a test may want it elsewhere.
3. All from environment variables, in TypeScript only: `HOME` is not always set, and a name made and then checked can be another
   program's by then.

## My calls

- `homedir`: `HOME` or `USERPROFILE`, and the system's own record when that is not set or empty.
- `tmpdir`: `TMPDIR`, `TMP`, `TEMP`; on Windows `TEMP`, `TMP`, the system's; no separator at its end. It is not looked at.
- `mkdtempSync` makes the folder in one step, so it is never one that is there. On Linux it is for the user only.
- `TemporaryDirectory` keeps the full path, so a `chdir` in between does no harm; one that is gone already is no error.
- Not there: memory, processors, users.

## Size

Windows, release: a program without them is as large as before. One that makes a temporary folder and asks for `tmpdir`, `homedir` and
`availableParallelism` is 15 KB larger under gc and 26 KB under own than one that makes a folder with `mkdirSync`.
