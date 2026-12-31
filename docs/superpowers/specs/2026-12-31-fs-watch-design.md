# fs.watch

**Status:** approved 2026-12-31.

## Why

A tool that builds again, or starts a server again, when a file is saved has to know that one was. Reading a whole tree again and
again is slow, and late.

## What

```ts
interface WatchOptions { recursive?: boolean; ignore?: string[]; }
namespace fs {
    function watch(path: string, options?: WatchOptions): Watcher;
    class Watcher { path: string; changes(timeout?: number): string[]; close(): void; }   // and `using`
}
```

- `changes` waits for the first change, then until there was none for 50 ms, or for a second, and gives each path once, sorted,
  relative and with `/`. An empty list is a time that is up.
- One save of an editor is up to five notifications (Linux: a new file, a write, its end, and two of a rename).
- When the system has lost some, the answer is `["."]`: anything may have changed.
- `ignore` is for names, at any depth, and what they hold.

## Approaches

1. **The system's notifications, in a call that waits** (picked): `ReadDirectoryChangesW` and inotify. At once, and at no cost
   while nothing happens.
2. Callbacks, as in Node: they need an event loop.
3. Comparing the tree every so often: the same everywhere, network drives too, but slow for a large one.

## My calls

- Paths and not what happened to them: systems do not agree on that, and a save by way of a rename would be a removal and a new
  file. `fs.existsSync` tells whether it is there.
- A directory is told of when it comes and goes, not when something in it changes, which is told of itself.
- What happens before the first `changes`, and between two, is kept.
- Linux: one watch for each directory. What is in a new one by the time it is watched is told of as changed. Symbolic links to
  directories are not followed.
- A single file is `ENOTDIR`: an editor puts a new file in its place, and the old one would be watched. Watch its directory.
- The directory itself removed: `ENOENT`, once what was told of before is given.
- WebAssembly: `ENOSYS`.

## Size

Windows, release: a program without it is as large as before, and one that watches a directory is about as large as one that lists it
with `readdirSync`, 1 KB less under gc and 1 KB more under own.
