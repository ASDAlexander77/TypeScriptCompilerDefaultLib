# The terminal

## Why

The library carries command-line tools now: options, child processes, watching, stopping cleanly. What the user sees and types is
still bare: no colours, no width, no way to ask for a password, no text for `--help`.

Looked for in the compiler as well as in the library: neither has any of it.

## First: text in the Windows console

Tried in a real console with code page 850, which is what many Windows computers have:

- `console.log("é ─ 日本")` prints `├® ÔöÇ µùÑµ£¼`; the frame of `console.table` is broken in the same way;
- `é` typed for `console.readLine` arrives as the byte 82, and not as UTF-8.

A pipe or a file has always been right, so no test told. This is a fix of its own, before the rest:

- The first `console` output that goes to a console sets its output code page to UTF-8, and gives it back when the program ends. (Tried:
  the line above is right.) Ctrl+C gives it back as well; a program that is killed by another leaves it at UTF-8.
- `console.readLine` reads a console by `ReadConsoleW` and gives UTF-8. A pipe or a file is read as before.
- Found when it was built: Ctrl+C while `readLine` waited did not end the program at once. It could go on with `null`, as at the end of
  the input, and exit with 0. `readLine` waits for what Ctrl+C does now.
- Escape sequences are turned on at the same time (`ENABLE_VIRTUAL_TERMINAL_PROCESSING`), for the colours.
- A program that prints only by the compiler's `print` is not helped: that is not in this library.

## What it is

```ts
type ConsoleStyle = "bold" | "dim" | "italic" | "underline" | "inverse" | "red" | "green" | "yellow" | "blue" | "magenta"
    | "cyan" | "white" | "gray";

namespace console {
    function isTerminal(stream?: "stdin" | "stdout" | "stderr"): boolean;    // stdout when not given
    function columns(otherwise?: int): int;                                  // 80 when stdout is no terminal
    function styleText(style: ConsoleStyle, text: string, stream?: "stdout" | "stderr"): string;
    function clear(): void;
    function readHidden(prompt?: string): string | null;
}

namespace process {
    function optionsHelp<T, D, S = {}>(defaults: T, about: D, short?: S): string;
}
```

```ts
function options() {
    return { port: 8080, outDir: "dist", verbose: false, help: false };
}

const { values } = process.parseArgs(options(), { p: "port", h: "help" });
if (values.help) {
    console.log("usage: serve [options] [folder]\n");
    console.log(process.optionsHelp(options(), { port: "where to listen", verbose: "tell more", help: "this text" },
        { p: "port", h: "help" }));
}
```

```text
usage: serve [options] [folder]

  -p, --port <number>   where to listen (default: 8080)
      --out-dir <text>  (default: dist)
      --verbose         tell more
  -h, --help            this text
```

- **`styleText`** gives the text as it is unless the stream is a terminal, so a file or a pipe has no codes in it. `NO_COLOR` turns
  the colours off, `FORCE_COLOR` on, `TERM=dumb` off. For two styles, one inside of the other. A mistyped style does not compile.
  Pad first and then colour: `padEnd` counts the codes.
- **`readHidden`** shows the prompt, on stderr, and nothing of what is typed. The system's own line editing does the rest, so backspace works. Ctrl+C gives the terminal back as it was,
  and then does what it does elsewhere: it ends the program, or gives `null` within `process.untilStopped`. Input that is no terminal is
  read as by `readLine`.
- **`clear`** does nothing unless stdout is a terminal, as in Node.
- **`optionsHelp`** gives the text and prints nothing. An option without a text is there with its default. A text for an option that
  does not exist is an `Error`: the compiler does not find it. `parseArgs` stays as it is, and `help` is an option as any other.
- WebAssembly: no stream is a terminal.

## Not in it

Moving the cursor, progress bars, menus, single keys, more than 16 colours, the event of a new width. Subcommands.

## Approaches

1. **In `console` and `process`, generic functions over a few in C++ (picked).** Only in the programs that use them.
2. Node's names, `process.stdout.isTTY` and `util.styleText`: there is no `process.stdout` here, and a global `util` or `terminal`
   would be in the way of a program's own.
3. `--help` made by `parseArgs` itself: every program that takes options would carry it, and `parseArgs` is kept small.

## Size

Windows, release. The fix for the console: 0 to 1 KB in each program that prints. The rest, only in a program that uses it:

| | gc | own |
|---|---|---|
| `columns`, against a number | +1.5 KB | +1.5 KB |
| `readHidden`, against `readLine` | +1.5 KB | +2 KB |
| `optionsHelp`, after `parseArgs` | +12.5 KB | +22 KB |
| `styleText`, against the codes by hand | +16 KB | +17 KB |

`styleText` was 260 KB at first: `replaceAll` brings the regular expressions with it.

## Tests

- `tests/console_terminal.ts`: what is given without a terminal (no codes, 80 columns, `clear` prints nothing), the styles with
  `FORCE_COLOR`, `readHidden` from a pipe. `tests/process_options_help.ts`: the text, names, letters, defaults, a wrong name.
- A real terminal, by a script outside of the suite as for Ctrl+C: a Windows pseudo console and a Linux pty, for the text, the colours,
  the width, hidden input, backspace, and Ctrl+C with the echo back on.
- All memory models, release and debug, compiled and JIT, Windows and Linux.

## Order

Two pull requests: the console's text on Windows, then the rest.
