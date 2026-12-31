# path

**Status:** approved 2026-12-31.

## Why

`fs` and `child_process.spawnSync` take paths, and a program has to put them together by hand, with `/` and `\` its own care.

## What

Node's `path`, in TypeScript only: `join`, `resolve`, `normalize`, `relative`, `isAbsolute`, `dirname`, `basename`, `extname`,
`parse`, `format`, and `sep()` and `delimiter()`, which are functions as a namespace here holds no values. `path.posix` and
`path.win32` have the same functions with one system's rules, wherever the program runs. Nothing but the working directory
is read, by `resolve` and `relative`.

Not there: `toNamespacedPath`, `matchesGlob`, and `import ... from "path"`, as with `fs`.

## Approaches

1. **Node's results, written here** (picked).
2. `std::filesystem`: less code, other results than Node's, and only the rules of the system it is built for.
3. `/` only: wrong for drives and network paths.

The name is safe: a program's own `path`, a parameter, variable, function, namespace or import, comes first (tried under gc
and own).

## Tests

`scripts/gen_path_cases.mjs` asks Node and writes `tests/path_cases.stdin`, which `tests/path_cases.ts` checks for both systems'
rules on each. With a number it writes as many random cases instead, for a wide comparison by hand. `tests/path.ts` has what
depends on the system or the working directory.
