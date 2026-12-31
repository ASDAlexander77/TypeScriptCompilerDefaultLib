# fs.openSync

**Status:** approved 2026-12-31.

## Why

`fs` reads and writes files as a whole. A file larger than memory, a part in the middle of one, or a log that is kept open
cannot be done from TypeScript.

## What

`fs.openSync(path, flags = "r")` gives an `fs.File`:

- `read(buffer, position?)`: how many bytes it read; it fills the buffer unless the file ends first, as `Stdio.read` does.
- `readLine()`: the next line without its line break, `undefined` at the end.
- `write(bytes, position?)`, `writeText(text)`: all of it, or an error.
- `position`, to read and to set, `size()`, `truncate(length)`, `sync()`.
- `close()`, also by `using`. Twice is no error; anything else on a closed file is `EBADF`.

The flags are Node's `r`, `r+`, `w`, `w+`, `a`, `a+`, and `x` with `w` or `a`. With a `position` given, the file's own does not
move. With `a` all is written at the end, wherever that is by then, and a `position` for it is an error. A directory is
`EISDIR` on every system. Positions are numbers, exact up to 2^53. Errors are worded as the rest of `fs` has them.

On Windows others may read, write, rename and delete a file that is open, as in Node. A `File` is for one thread.

Not there: locks, watching, async, other encodings than UTF-8.

## Approaches

1. **An object** (picked): `using` closes it, and once closed it cannot mean another file. It has a buffer, so it can read lines.
2. Node's `readSync(fd, ...)` with a number: Node's code runs as it is, but a number is easily left open or used after it was
   closed, and has no lines.

The file keeps its position itself and reads and writes at it (`pread`, `ReadFile` with an offset). What is not a disk file, a
pipe or a terminal, has no positions and is read and written in order.

Nothing is buffered on writing: what was written is with the system when the call returns.

## Tests

`tests/fs_open.ts`: each function, each flag and each error, and a few thousand random calls compared with the same on an array.
