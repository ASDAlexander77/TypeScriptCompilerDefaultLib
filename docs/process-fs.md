# process / os / fs / child_process / path

The command line, the environment, the working directory, the file system and other programs, synchronously.
They are namespaces in `src/generics/lib.generics.ts` over the C++ wrappers `src/wrappers/os.cpp`,
`src/wrappers/file.cpp`, `src/wrappers/watch.cpp`, `src/wrappers/stop.cpp` and `src/wrappers/process.cpp`. `path`, which only works on text, has no wrapper.

## process

Node's `process`, with functions where Node has properties (a namespace in the library holds no
state of its own, so `argv` and `env` are read when they are asked for):

```ts
namespace process {
    function argv(): string[];                       // Node: process.argv
    function getEnv(name: string): string | undefined; // Node: process.env[name]
    function setEnv(name: string, value: string): void;
    function unsetEnv(name: string): void;           // Node: delete process.env[name]
    function env(): [string, string][];              // every variable, [name, value]
    function cwd(): string;
    function chdir(directory: string): void;
    function pid(): int;
    function platform(): string;                     // "win32", "linux", "android", "darwin"
    function exit(code?: int): void;
    function parseArgs(defaults, short?, args?);      // the command line's options: below
    function optionsHelp(defaults, about, short?): string;    // a text for --help: below
}
```

- `argv()[0]` is the program, and its arguments follow it. Under the JIT the program is the script:
  `tslang --opt script.ts a b` gives `["script.ts", "a", "b"]`, what `main(argc, argv)` gets, without
  tslang's own options. (Up to `v0.0-pre-alpha159` it gave tslang's whole command line.) Arguments
  that start with `-` go after a `--`: `tslang script.ts -- a --b`. A compiled program's arguments are
  read from `/proc/self/cmdline` on Linux and Android, from `GetCommandLineW` on Windows.
- `setEnv` and `unsetEnv` change the environment of this process and of the processes it starts.
  A name that is empty or has an `=` in it is an `Error` (`EINVAL`). Unsetting a variable that is
  not set is no error. On Windows the variables are read and written through the Win32 API, which
  every C runtime in the process shares (under the JIT this library has a C runtime of its own),
  and names are case-insensitive there, as always on Windows.
- `exit(code)` flushes every C stream and ends the process: nothing after it runs, no `finally`
  block either. Under the JIT on Windows it flushes this library's streams (`console.log`,
  `Stdio`), not the host's, so text from `print()` not yet flushed may be lost there.

### Options

`parseArgs` takes the options as an object with their defaults, and gives it back filled in, with its types:

```ts
const { values, positionals } = process.parseArgs({
    port: 8080,                // --port 9000, --port=9000
    verbose: false,            // --verbose
    outDir: "dist",            // --out-dir build
    include: <string[]>[],     // --include a --include b
}, { p: "port", v: "verbose" });   // -p 9000, -p9000, -v

console.log(values.port + 1);  // a number
console.log(positionals);      // what is no option
```

- The default says what an option takes. `8080` is for whole numbers and `1.5`, or `<number>8080`, for any; `"dist"` for text;
  `false` or `true` is a switch; a `string[]` may be given several times. Of the others the last one counts.
- A field `outDir` is `--out-dir`, and `useHTTPProxy` is `--use-http-proxy`.
- `--no-verbose` turns a switch off, and `-vq` is `-v -q`. After `--` nothing is an option, and a `-` alone never is.
- A value that starts with `-` is taken for the next option, unless it is a number for one that takes numbers:
  `--out-dir=--odd` gives it all the same.
- A mistake is an `Error` whose message is for the user: `Unknown option '--prot'`, `Option '--port' needs a number, not 'abc'`.
- Without `args`, the third parameter, it takes `argv()` without the program. For the second give `{}` when there are no letters.
- An option has to have a default: `""` or `-1`, say, for one that was not given. A default of a type such as
  `string | undefined` does not compile.
- Under `-mm=own` give `defaults` and `short` as literals, not as a variable of an interface or an index signature's type.
- `help` is an option as any other, and `optionsHelp` makes its text: below. There are no subcommands. It is not Node's `util.parseArgs`, which gives only text and switches.

```ts
function options() {
    return { port: 8080, outDir: "dist", help: false };
}

function main() {
    try {
        const { values, positionals } = process.parseArgs(options(), { p: "port", h: "help" });
        if (values.help) {
            console.log("usage: serve [options] [folder]\n");
            console.log(process.optionsHelp(options(), { port: "where to listen", help: "this text" }, { p: "port", h: "help" }));
            return;
        }

        console.log(values.port, positionals.length > 0 ? positionals[0] : ".");
    } catch (e: Error) {
        console.error(e.message);
        process.exit(2);
    }
}
```

```text
usage: serve [options] [folder]

  -p, --port <number>   where to listen (default: 8080)
      --out-dir <text>  (default: dist)
  -h, --help            this text
```

`optionsHelp` takes the same defaults and letters, and what each option is for, by its field. One without a text is there with its
default. A text for a field there is not is an `Error`.

## os

```ts
namespace os {
    function homedir(): string;              // the user's own directory
    function tmpdir(): string;               // where temporary files go
    function hostname(): string;
    function availableParallelism(): int;    // how many threads are worth starting, at least 1
    function EOL(): string;                  // "\n", and "\r\n" on Windows
}
```

- The names and the results are Node's; `EOL` is a function, as `path.sep` is.
- `homedir` is `HOME`, or `USERPROFILE` on Windows, and what the system has on record when that is not set.
- `tmpdir` is the first of `TMPDIR`, `TMP` and `TEMP` that is set, or `/tmp`; on Windows of `TEMP` and `TMP`, or the system's.
  There is no separator at its end. Whether the directory is there is not looked at.

## fs

```ts
namespace fs {
    function existsSync(path: string): boolean;
    function statSync(path: string): FileStats;   // { isFile, isDirectory, size, mtimeMs }
    function readFileSync(path: string): Uint8Array;
    function readTextFileSync(path: string): string;
    function writeFileSync(path: string, data: Uint8Array): void;
    function writeTextFileSync(path: string, text: string): void;
    function appendFileSync(path: string, data: Uint8Array): void;
    function appendTextFileSync(path: string, text: string): void;
    function readdirSync(path: string): string[];
    function mkdirSync(path: string, options?: { recursive?: boolean }): void;
    function mkdtempSync(prefix: string): string;
    function mkdtempDisposableSync(prefix: string): TemporaryDirectory; // { path, remove() }
    function rmSync(path: string, options?: { recursive?: boolean, force?: boolean }): void;
    function rmdirSync(path: string): void;
    function renameSync(oldPath: string, newPath: string): void;
    function copyFileSync(src: string, dest: string): void;
    function openSync(path: string, flags?: string): File; // a file that stays open: below
    function watch(path: string, options?: WatchOptions): Watcher; // what changes in a directory: below
}
```

- The names are Node's. Node's `readFileSync(path, "utf8")` and its `writeFileSync` that takes a
  string are `readTextFileSync` and `writeTextFileSync` here (Deno's names), since a function here
  has one result type: `readFileSync` gives bytes, `writeFileSync` takes them.
- Text is UTF-8, and a string ends at its first 0, so a file that is not text is read with
  `readFileSync`. Paths are UTF-8 on every platform; on Windows they go through the wide API, so a
  name outside the ANSI code page works.
- `statSync` follows symbolic links. `size` is in bytes; `mtimeMs` is the last modification in
  milliseconds since 1970, as `new Date(ms)` takes it (to the second on Windows).
- `readdirSync` gives the names in the directory, without `.` and `..`, sorted: the operating system
  gives them in no set order.
- `mkdirSync` without `recursive` needs the parent, and a directory already there is `EEXIST`; with
  it every missing parent is made too and a directory already there is no error.
- `mkdtempSync` makes a directory of a name that no other has, `prefix` and six random letters, and gives its path. On Linux only
  the user can open it. `mkdtempDisposableSync` gives an object that removes it again, with all it holds, at the end of a `using`
  block. Under `-mm=own` a `using` like this one, or of `openSync`, does not compile inside a `try`
  (TypeScriptCompiler#2908): put it in a function, and call that there.
- When an error passes through its block, a `using` of what a function gives is not ended (TypeScriptCompiler#2912): the
  temporary directory stays, and a file, a watcher or a program that `openSync`, `watch` or `spawn` gave stays open or running. One
  that `new` makes is ended: `using temp = new fs.TemporaryDirectory("build-")`. So is what a `finally` closes.
- `rmSync` removes a file; a directory only with `recursive`, and then all it holds (`EISDIR`
  without). With `force` a path that is not there is no error. `rmdirSync` removes an empty
  directory.
- `renameSync` and `copyFileSync` replace a file already at the destination.
- Files of 2 GB or more are an `EFBIG` error: lengths are an `int`, as `Stdio`'s are. `openSync` reads them in parts.

```ts
using temp = fs.mkdtempDisposableSync(path.join(os.tmpdir(), "build-"));
fs.writeTextFileSync(path.join(temp.path, "a.txt"), "a");      // gone after the block
```

An error is an `Error` whose message is Node's: the code, what it means, the call and the path.

```ts
try {
    fs.readTextFileSync("settings.json");
} catch (e: Error) {
    console.log(e.message); // ENOENT: no such file or directory, open 'settings.json'
}
```

The code is one of `ENOENT`, `EEXIST`, `EACCES`, `EPERM`, `ENOTDIR`, `EISDIR`, `ENOTEMPTY`, `EBUSY`,
`EINVAL`, `ENAMETOOLONG`, `EXDEV`, `EFBIG`, `ENOSPC`, `EROFS`, `EMFILE`, `E2BIG`, `ENOEXEC`, `ENOSYS`, `ENOMEM`,
`EAGAIN`, `ECHILD`, `EBADF`, `ESPIPE`, `EPIPE`, `ETIMEDOUT`, or `EIO` for any other; what
it means is the C runtime's wording, so its letter case differs between platforms.

### A file that stays open

For a file larger than memory, a part in the middle of one, or a log:

```ts
using log = fs.openSync("big.log");    // closed at the end of the block
let line: string | undefined;
while ((line = log.readLine()) != undefined) {
    console.log(line);
}

using data = fs.openSync("data.bin", "r+");
const head = new Uint8Array(16);
data.read(head, 4096);                 // 16 bytes from position 4096 on
data.position = data.size();
data.write(head);                      // at the end
```

```ts
class File {                           // fs.File
    path: string;
    position: number;                  // where the next read or write starts
    read(buffer: Uint8Array, position?: number): int;
    readLine(): string | undefined;
    write(bytes: Uint8Array, position?: number): void;
    writeText(text: string): void;
    size(): number;
    truncate(length?: number): void;
    sync(): void;                      // until it is on the disk
    close(): void;
}
```

| flags | reads | writes | |
|---|---|---|---|
| `r`, without any | yes | no | the file must be there |
| `r+` | yes | yes | the file must be there |
| `w`, `w+` | `w+` | yes | creates the file, or empties it |
| `a`, `a+` | `a+` | at the end | creates the file, or leaves it as it is |

With an `x` as well, `wx` or `ax+`, the file must not be there yet: `EEXIST`.

- It is an object, where Node has a number and `fs.readSync(fd, ...)`: `using` closes it, and once closed it is an `EBADF` error
  and never another file. `close` a second time does nothing.
- `read` fills the buffer unless the file ends first and says how many bytes it read, 0 at the end. With a `position` it reads
  there, and the file's own does not move; so does `write`.
- `readLine` leaves out the `\n` or `\r\n`. A line that was read at the end without one is given as it is, so what is added to it
  later is another. As a string ends at its first 0, text with one in it is for `read`.
- With `a` all is written at the end, wherever that is by then, also when several programs write. `position` is for reading
  only, and `write` with one is an `EINVAL` error.
- Each write goes to the system at once, a few microseconds: join many small ones first. `sync` also waits for the disk.
- Positions go past 2 GB. One that is negative or not whole is an `EINVAL` error. A pipe or a terminal has none (`ESPIPE`)
  and is read in order.
- A `File` is for one thread; threads that share a file open it each. On Windows, as in Node, others may read, write, rename
  and delete it while it is open.

### Watching a directory

`fs.watch` tells what changes in a directory:

```ts
const ignore = ["node_modules", ".git"];
const options: WatchOptions = { recursive: true, ignore: ignore };
using watcher = fs.watch("src", options);
while (true) {
    const changed = watcher.changes();     // waits: ["app.ts", "lib/util.ts"]
    console.log(`${changed.length} changed, building`);
    child_process.spawnSync("make", [], { stdio: "inherit" });
}
```

```ts
interface WatchOptions {
    recursive?: boolean;                   // what is below its directories too
    ignore?: string[];                     // names left out wherever they are, with what they hold
}

namespace fs {
    function watch(path: string, options?: WatchOptions): Watcher;
}

class Watcher {                            // fs.Watcher
    path: string;
    changes(timeout?: number): string[];
    close(): void;
}
```

- `changes` waits for a change, and then until there was none for 50 ms, as one save is several changes; one that goes on is
  given after a second. Each path is there once, sorted, from the directory on and with `/` on every system.
- With `timeout` the list is empty when nothing changes in so many milliseconds; `0` only takes what there is.
- A path is one that was made, written to, renamed or removed: `fs.existsSync` tells whether it is there now. A rename gives both
  names. A directory is told of when it comes and goes, and not when something in it changes.
- What happens between two calls is kept. When that is more than the system keeps, the answer is `["."]`: anything may have
  changed.
- What a program writes itself is a change too: `ignore` the directory it builds into, or watch another.
- It is for directories: a file is an `ENOTDIR` error, as many editors put a new file in its place. Once the directory itself is
  removed, `changes` is an `ENOENT` error.
- On Linux each directory below is watched by itself, and the system has a limit for them (`fs.inotify.max_user_watches`, `ENOSPC`
  past it); what is ignored does not count. Links to directories are not followed.
- Drives of another computer may not tell of changes, and under WSL those of Windows (`/mnt/c`) do not.
- A `Watcher` is for one thread. WebAssembly has none: `ENOSYS`.

## child_process

`spawnSync` runs a program, waits for its end, and gives its status and output:

```ts
interface SpawnSyncOptions {
    cwd?: string;             // the directory it runs in
    env?: [string, string][]; // all of its environment, as process.env() gives it
    input?: string;           // text for its stdin; bytes are the last argument
    timeout?: number;         // milliseconds
    stdio?: string;           // "pipe", or "inherit": it has this program's stdin, stdout and stderr
}

namespace child_process {
    function spawnSync(command: string, args?: string[], options?: SpawnSyncOptions, input?: Uint8Array): SpawnSyncResult;
}

class SpawnSyncResult {
    status: int;       // what it ended with; -1 when it was killed
    signal: string;    // then the signal, "SIGSEGV"; "" on Windows
    timedOut: boolean;
    stdout(): string;
    stderr(): string;
    stdoutBytes(): Uint8Array;
    stderrBytes(): Uint8Array;
}
```

```ts
const r = child_process.spawnSync("git", ["log", "-1"], { timeout: 5000 });
if (r.status != 0) {
    console.error(r.stderr());
}
console.log(r.stdout());

// bytes in, bytes out
const zipped = child_process.spawnSync("gzip", ["-c"], undefined, fs.readFileSync("a.txt"));
fs.writeFileSync("a.gz", zipped.stdoutBytes());

// one variable more
const env = process.env();
const more: [string, string] = ["LANG", "C"];
env.push(more);
const options: SpawnSyncOptions = { env: env };
child_process.spawnSync("make", [], options);
```

- There is no shell: the program gets each argument as it is, with its spaces and quotes, and `*` or `|` mean nothing.
  For those run `sh -c` or `cmd /c`, and never with text from outside in the command.
- What keeps the program from starting is an `Error`, `ENOENT: no such file or directory, spawn 'x'`. A status that is not
  0 is none: look at `status`.
- With `timeout` the program is killed once the time is up: `timedOut` is true, `status` is -1, and the output so far is
  there. What the program itself started may go on.
- Without one the call ends when the program has ended and its stdout and stderr are closed, as in Node. A program it
  leaves running with them, `sh -c "server &"`, keeps the call waiting.
- A name without a `/` is looked up in the `PATH` of `env`, or this program's when `env` has none. A path is relative to
  `cwd`. On Windows `.com` and `.exe` may be left out, and the current directory is not searched.
- On Windows a `.cmd` or `.bat` file, as `npm` is, is refused: `cmd` runs it and reads its arguments by rules of its own, so
  an argument could run another command. `spawnSync("cmd", ["/c", "npm", "ci"])` runs it.
- `SYSTEMROOT` is added to `env` on Windows when it is not there, as Node does: many programs do not start without it.
- Without input the program's stdin is empty; with `stdio: "inherit"` it is this program's. `inherit` captures nothing.
  Under the JIT on Windows text from `print()` may come after the program's, as with `exit`.
- On Linux a process that ignores `SIGCHLD` stops doing so with its first `spawnSync`: it would not learn how a program
  ended.
- Several threads may run programs at once. Output of 2 GB or more is an `EFBIG` error. WebAssembly has no other programs:
  `ENOSYS`.

### A program that runs

`spawn` starts a program and returns, to talk to it while it runs:

```ts
using server = child_process.spawn("python", ["-u", "server.py"], { stderr: "inherit" });
const ready = server.readLine(5000);       // undefined when it says nothing within 5 seconds

using sort = child_process.spawn("sort");
sort.writeText("b\na\n");
sort.closeStdin();                         // that was all
let line: string | undefined;
while ((line = sort.readLine()) != undefined) {
    console.log(line);
}

sort.wait();
console.log(sort.status);
```

```ts
interface SpawnOptions {
    cwd?: string;             // these two as spawnSync's
    env?: [string, string][];
    timeout?: number;         // milliseconds, for the whole run
    stdio?: string;           // "pipe", or "inherit": it has this program's stdin, stdout and stderr
    stderr?: string;          // stderr alone: "pipe", "inherit", or "stdout" for both in one stream
}

namespace child_process {
    function spawn(command: string, args?: string[], options?: SpawnOptions): ChildProcess;
}

class ChildProcess {                       // child_process.ChildProcess
    pid: int;
    running: boolean;
    status: int;                           // what it ended with; -1 while it runs, and when it was killed
    signal: string;                        // then the signal, "SIGTERM"; "" on Windows
    timedOut: boolean;                     // killed for the options' timeout
    stdoutEnded: boolean;                  // all of it was read
    stderrEnded: boolean;
    writeText(text: string): void;
    write(bytes: Uint8Array): void;
    closeStdin(): void;
    readLine(timeout?: number): string | undefined;
    readErrorLine(timeout?: number): string | undefined;
    read(timeout?: number): Uint8Array | undefined;       // whatever there is, as soon as there is any
    readError(timeout?: number): Uint8Array | undefined;
    wait(timeout?: number): boolean;       // whether it has ended
    kill(signal?: string): boolean;        // "SIGTERM"; false when it has ended
    close(): void;
}
```

- It is an object that waits, where Node has events. A call that waits takes the program's other output into memory meanwhile, so
  a full pipe stops neither side; the later reads give it.
- A read gives `undefined` at the end of the output, and when there is nothing within `timeout` milliseconds: `stdoutEnded` tells
  which. Half a line stays for the next read, and `0` only takes what is there.
- Many programs keep their output back when it is not for a terminal, and a line then comes late, or at the end. Some have an
  option for it, as python's `-u`.
- `readLine` leaves out the `\n` or `\r\n`. As a string ends at its first 0, output with one in it is for `read`.
- `wait` closes stdin first, as a program that reads it would never end. It waits for the program only: one that it left running
  may still hold its output, and then a read waits for that one.
- `using`, or `close`, kills the program when it still runs. Without them it goes on, even when this program ends. What the
  program itself started goes on in any case.
- `kill` asks a program to end on Linux, and `wait(5000)` then tells whether it did. On Windows it ends it at once, by any of
  `SIGTERM`, `SIGKILL`, `SIGINT`, `SIGQUIT` and `SIGHUP`.
- When the time of the options is up, the program is killed by the first call after that, not before.
- `write` is an `EPIPE` error when the program has ended or has closed its stdin, and `ETIMEDOUT` when its time was up.
- A `ChildProcess` is for one thread; several threads may each have their own.
- What is said of `spawnSync` above about the shell, the `PATH`, batch files, `SYSTEMROOT`, `SIGCHLD`, starting and WebAssembly holds
  here too.

## Stopping cleanly

Ctrl+C ends a program where it is, and nothing is cleaned up. Within `process.untilStopped` it ends the wait that the program is
in, by an error, so that `using` and `finally` do their work:

```ts
function build() {
    using temp = new fs.TemporaryDirectory("build-");
    using watcher = new fs.Watcher("src");
    while (true) {
        const changed = watcher.changes();     // Ctrl+C ends this
        console.log(`${changed.length} changed`);
    }
}

const stopped = process.untilStopped(() => { build(); });
console.log(stopped ? "stopped" : "finished");
```

```ts
namespace process {
    function untilStopped(run: () => void): boolean;   // whether it was stopped
    function stopping(): boolean;                      // the same meanwhile, for a long calculation
}

class StopError extends Error { }                      // what the wait throws
```

- What stops it: Ctrl+C; on Linux also `SIGTERM` (`kill`, `docker stop`) and `SIGHUP` (the terminal is closed); on Windows also
  Ctrl+Break, and closing the window, which leaves a few seconds.
- **A second one ends the program at once**, as without `untilStopped`: a program that does not get to its end is not stuck. One
  that comes within 200 ms is taken for the first.
- The waits: `sleep`, `fs.watch`, those of `spawn` and `WebSocket`, `spawnSync`, `fetch` (on Linux within a second), and
  `Worker`'s `receive` and `dispatch`. `console.readLine` gives `null`, as at the end of the input. A wait is ended within 50 ms.
- `http.Server.run` returns, as after `close`. A handler is not disturbed, whatever it waits for, and its answer is sent.
- `spawnSync` gives its program two seconds to end by itself, and then ends it. Ctrl+C goes to it as well; `SIGTERM` and `SIGHUP`
  are passed on.
- Only one wait is ended: what cleans up may wait itself. A `catch` of all errors around the wait takes the `StopError` too: ask
  `process.stopping()` there.
- It is for the thread that calls it, and for one at a time. `Thread.join`, `Worker.join` and `Atomics.wait` are not ended.
- Until TypeScriptCompiler#2912 is done, a `using` is ended by an error only when it is made by `new`, as above.
- WebAssembly: the function is run, and nothing stops it.

## path

Node's `path`: paths as text, by the rules of the system the program runs on.

```ts
namespace path {
    function join(...parts: string[]): string;
    function resolve(...parts: string[]): string;     // absolute, from the working directory
    function normalize(p: string): string;
    function relative(from: string, to: string): string;
    function isAbsolute(p: string): boolean;
    function dirname(p: string): string;
    function basename(p: string, suffix?: string): string;
    function extname(p: string): string;
    function parse(p: string): ParsedPath;            // { root, dir, base, ext, name }
    function format(parts: PathParts): string;        // the same, each optional
    function sep(): string;                           // Node: path.sep
    function delimiter(): string;                     // Node: path.delimiter
}
```

```ts
path.join("build", "..", "dist", "app.js"); // dist/app.js, on Windows dist\app.js
path.basename("/a/b.test.ts", ".ts");       // b.test
path.relative("/a/b/c", "/a/d");            // ../../d
path.win32.dirname("C:\\a\\b.txt");         // C:\a, on Linux too
```

- `path.posix` and `path.win32` have the same functions with the rules of one system, wherever the program runs.
- The results are Node's (v26), its odd ones too: `scripts/gen_path_cases.mjs` asks Node, and `tests/path_cases.ts` compares.
- Only `resolve` and `relative` look at anything but the text, and that is the working directory. `normalize` takes `a/..`
  away whether or not `a` is a symbolic link.
- `sep` and `delimiter` are functions, as `process.argv` is. `toNamespacedPath` and `matchesGlob` are not there.
- It is there without an `import`, and `import ... from "path"` finds no module, as with `fs`. A program's own `path`, a
  variable, a parameter or an import, comes before it.

## Example

```ts
function main() {
    const args = process.argv();
    const dir = args.length > 1 ? args[args.length - 1] : process.cwd();
    for (const name of fs.readdirSync(dir)) {
        const stats = fs.statSync(dir + "/" + name);
        console.log(stats.isDirectory ? `${name}/` : `${name} ${stats.size}`);
    }
}
```
