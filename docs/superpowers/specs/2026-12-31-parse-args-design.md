# process.parseArgs

**Status:** approved 2026-12-31.

## Why

A command-line tool has files, paths, processes and HTTP in the library, but takes `process.argv()` apart by hand: conversions,
`--name=value`, short letters and messages for mistakes, each time anew.

## What

`process.parseArgs(defaults, short?, args?)` gives `values`, the object `defaults` filled in, and `positionals`, a `string[]`.

- The type of an option is its default's: a whole number, a number, a string, a boolean for a switch, or a `string[]` for one
  that may be given several times. Another type is an error when the program is compiled or run.
- `outDir` is `--out-dir`. `short` is `{ o: "outDir" }`, for `-o`.
- `--name value`, `--name=value`, `-n value`, `-nvalue`, `-n=value`; `-vq` is `-v -q`; `--no-name` turns a switch off; `--` ends the
  options; a `-` alone is a positional.
- Of an option given twice the last counts; a list gets each.
- A value that starts with `-` has to be given with `=`, unless it is a number: it is likely another option, and the value was
  forgotten.
- A mistake is an `Error` whose message can be shown to the user.
- `args` is `process.argv()` without the program when it is not given.

Not there: `--help`, subcommands, options that must be given.

## Approaches

1. **The defaults as an object of the program's** (picked). Its type is the result's, so `values.port` is a number without a cast.
2. Node's `util.parseArgs`, with a description of each option. A mapped type would have to give the result its type, which the
   compiler does not do, so each value would be a text to convert.
3. An object with `args.number("port", 8080)`: typed, but it cannot tell an unknown option until all were asked for.

It is `process.parseArgs`, as its arguments are not those of Node's `util.parseArgs`.

## Limits of the compiler

- A default of a type such as `string | undefined` does not compile, and a field that holds `undefined` is not seen
  (TypeScriptCompiler#2886): the default for "not given" is `""` or another value.
- `const kind = typeof values[k]` in the loop crashes it (TypeScriptCompiler#2887): the test is written out each time.
- Under own a dictionary for the short letters, or an interface for the defaults, is refused: both are literals.

## Size

Over a loop written by hand that knows three options and checks nothing (Windows, release), five options add 18 KB under gc, 19 under
none, 25 under own and 34 under rc. For that the reading of the arguments is outside of `parseArgs`, which is compiled for each
set of options, and no value goes through an `any`.
