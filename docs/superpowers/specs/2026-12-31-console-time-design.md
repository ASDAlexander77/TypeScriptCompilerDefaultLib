# console.time and console.count

## Why

To see how long a piece of a program takes, one writes `performance.now()` twice and formats the difference. JavaScript has
`console.time` for it. A program that uses it does not compile today ("Can't resolve property 'time' of type console").

`console.table` was to be part of this. It is there already: the compiler makes it, in Node's format, with a list of columns, maps,
nested rows, `console.group` and wide characters, and alike under gc and own.
Only the README does not tell of it, nor of `console.dir`.

## What it is

```ts
namespace console {
    function time(label?: string): void;
    function timeLog(label?: string, ...data: string[]): void;
    function timeEnd(label?: string): void;
    function count(label?: string): void;
    function countReset(label?: string): void;
}
```

```ts
console.time("load");
const rows = load();
console.timeLog("load", rows.length);     // load: 32.139ms 500
save(rows);
console.timeEnd("load");                  // load: 1.143s

for (const word of words) console.count(word);     // a: 1, b: 1, a: 2
```

- As in Node: the label is "default" when there is none; milliseconds with up to three decimals, from a second on seconds
  (`1.143s`), from a minute on `1:02.345 (m:ss.mmm)`, from an hour on `1:00:02.345 (h:mm:ss.mmm)`.
- They print by `console.log`, so within `console.group` they are moved to the right too.
- `time` of a label that runs already, and `timeLog` or `timeEnd` of one that does not, print Node's warning to stderr and change
  nothing. Nothing is thrown.
- Timers and counts belong to the program, not to a thread: one thread may end what another began.
- README: these, and `console.table` and `console.dir`.

## Not in it

- `console.clear`: it must do nothing when the output is a file, which needs to know a terminal. It goes with that work.
- `console.trace`: `new Error().stack` has it today; in a release build that is addresses only.

## Approaches

1. **Generic functions in `lib.generics.ts`, the starts and counts in C++ (picked).** Compiled only into a program that uses them.
2. The same with a `Map` in TypeScript: tried, and each program was 98 KB larger, `console.log("hi")` too.
3. Methods of the `console` class in `lib.ts`: all of its methods are in each program that prints.

## Size

Windows, release, against main. A program without it: not larger (at most 0.5 KB). One with `time` and `timeEnd`, against the same
by hand with `performance.now()`: +11 KB under gc, +15 KB under own.

## Tests

`tests/console_time.ts`: the text of a time in each range, by the function that makes it; labels and "default"; the warnings;
counts and their reset; within a group; two threads. All memory models, release and debug, compiled and JIT, Windows and Linux.

## Where

A new `src/wrappers/console.cpp`, in the five build scripts; `lib.native.d.ts`; `lib.generics.ts`; README.
