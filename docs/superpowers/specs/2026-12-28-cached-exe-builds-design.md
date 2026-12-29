# Build executables in parallel, then with a module cache

Status: approved 2026-12-28. Delivery 1 is built (plan: `plans/2026-12-28-parallel-exe-builds.md`, [TypeScriptCompiler#2653](https://github.com/ASDAlexander77/TypeScriptCompiler/pull/2653)); the others are not. All of the change is in TypeScriptCompiler; file references are to its
main at be6726b55, under `tslang/`.

## Why

`tslang --emit=exe` compiles a program and its imported `.ts` modules one after another, from source, on every build.
The JIT cache does the same work in parallel and keeps the results.

The modules of a real program, a game, release (`-O3`), gc, Windows x64, tslang alpha171:

| | `--emit=exe` today | JIT cache |
|---|---|---|
| 19 files, clean | 22 s | 3.5 s (8 jobs) |
| 19 files, nothing changed | 22 s | 0.1 s |
| 19 files, a function body edited in one of them | 22 s | 1.8 s (1 file compiled) |
| 19 files, an export added there | 22 s | 4.3 s (4 files compiled) |
| 77 files, clean | 202 s, then the link failed (#2628, fixed since) | 17.7 s (16 jobs) |

The JIT column has no link, and its objects are not an executable's.

- The largest module alone takes 13-19 s at `-O3`, about 9 s of it in LLVM's optimizer and code emission. It bounds
  the clean build, and editing it stays slow. That is separate work.
- The numbers are gc only. Under `-mm=own` the JIT cache refuses this program, though `--emit=exe` builds it (#2627).

### Which builds this helps

Programs built with `tslang --emit=exe`. **A CMake project's own build, such as this game's, is not one of them.** Its CMake compiles each file with
`--emit=obj`, which already runs in parallel, and links with the C++ linker. It gains nothing before delivery 4.

## Goals

- A clean `--emit=exe` build uses all cores.
- A rebuild compiles only the files whose result can change.
- The same program as today: behaviour, errors and warnings, and no larger executable.

## Non-goals

- `--emit=dll`, and any change to `--emit=obj` or to the JIT's behaviour.
- Making one large file compile faster.
- Sharing cached objects between machines.

## What would make this a failure

- A stale object linked into an executable. This is the worst case: it is wrong and says nothing.
- A valid program refused.
- Executables that grow because unused methods stay.

## Approaches considered

- **A. The JIT cache's scheduler and records, the exe route's code generation, and each module's facts saved for the
  whole-program steps** (chosen).
- **B. Link the JIT cache's objects as they are.** `--jit-native` already links them into a DLL. But they are made for
  this machine's CPU, tslang calls their start-up code, and unused methods stay: 2.18 MB instead of 1.82 MB for 19 files.
- **C. Compile in parallel and keep nothing.** Safe, but a rebuild costs as much as a clean build. It is delivery 1 of A.

## The JIT cache is not safe enough to copy as it is

Checking this design against the code found cases where the JIT cache uses a stale object today. Each was reproduced:

- a module whose import was removed still runs (#2629);
- a changed signature is missed with `--export=none` or `--embed-declarations=false`, and the program gives a wrong
  result (#2630);
- a new file that an import now resolves to is missed (#2631).

For a JIT run, deleting `__jit` cures that. An executable may already be with a user. So the cache comes after the parallel
build, off by default, and its rules below are stricter than the JIT's.

## Deliveries

1. **Parallel builds**, for gc, rc and none. No cache, on for everyone. The 77 files should take
   about 20 to 30 s instead of over 200: the longest module to generate (7 s) and then the longest to
   finish (the largest module, up to 18 s) set the limit.
2. **The cache**, for the same models, with `--exe-cache`.
3. **`-mm=own`.** Its declarations contain ownership facts that a pass writes, so they are known only after a module is
   finished. Modules have to be finished in import order. Until this has a design of its own, `own` builds as today.
4. **CMake projects.** Stop before the link, and write the list of objects and a dependency file for Ninja. The game's
   build shares each module between its examples; one cache per program would compile it once per example. This needs its
   own design too.

## Delivery 1: parallel builds

Today's route generates the MLIR of every module before finishing any, because some steps look at the whole program:

- **Classes read by key** (#2624, PR 2625, not merged yet): a module holding a subclass of a class another module reads by
  key is generated again.
- **Unused methods** (#1339, #1451): a method no module calls leaves its class's vtable.

The order stays, and each stage runs in parallel:

1. Generate all modules. Each has its own MLIR context, as today and as in the JIT cache. Today the imports are known
   only once the program's own module is generated, so a scan of the import statements, as the JIT cache does, starts them
   early. The program's list still decides which modules count, and their order.
2. Run the whole-program steps, on one thread.
3. Finish all modules: passes, LLVM, object.
4. Link.

- **Start-up order.** Each import's constructors get a number from a counter that is not safe with threads
  (`tslang.cpp:654`). The numbers are given out before stage 3, in today's order.
- **Messages.** Each module's errors and warnings are collected and printed in today's order, up to and including the
  first module that failed. They come from three places: generation, the passes, and `obj.cpp`.
- **Parses** are shared between modules, as in the JIT cache.
- **Object emission** has only run on one thread. Reading it found nothing that prevents more: the wasm exception option
  is global and always given the same value, so it is set once before. Delivery 1 starts by proving this with a test.
- **Memory.** All modules' MLIR is held until stage 3, as today. More modules are finished at once, so the peak is
  measured.

Option: `--jobs=n`. Default: all hardware threads. `--jobs=1` builds in the same order as today.

An import cycle, a program from stdin, `--obj`, `--emit=dll` and `--split-dwarf-output` keep today's route.

## Delivery 2: the cache

### What is saved

A folder beside the output, `<output>.cache/`, one program per folder. For each module: its object, its declarations, its
facts, its own warnings, and a record of what it was made from.

The facts are what the whole-program steps read:

- the class reads PR 2625 collects;
- slots read, classes read by name, bases and casts, vtable slots;
- the functions it refers to in other modules. A reference from a vtable is saved with its class and slot, because it does
  not count when that slot is dropped;
- whether it has facts at all: one module without them turns the unused-methods step off for the program.

### A rebuild

1. **Find the modules.** Start at the program and follow each module's own direct imports. The JIT records everything a
   module reached, which is the cause of #2629. Start-up order comes from the same walk, and must equal today's.
2. **Generate changed modules**, in import order where one changed module imports another. An import is always declared
   from declarations. Mixing declarations with source has made a generic's instance twice (`jitcache.cpp:726`).
3. **Generate the importers** of each module whose declarations changed, until none is left.
4. **Run the whole-program steps** on the facts of all modules, saved and new. A module whose part changed is generated
   again and gives new facts. Repeat until nothing changes. The result is always worked out from the facts of the code
   being linked, never from older ones.
5. **Finish** the generated modules in parallel, then link.

What applies to the whole program is worked out on every build and not saved: whether a shared library is loaded (which
also decides which collector is linked), an import cycle, and `--whole-program`.

An edit that adds the first call of a method also compiles the modules defining that method.

### Facts must not depend on the route

A module's facts today include calls made by the modules it imports, when it reads those from source, and not when it reads
their declarations. A clean build and a rebuild would then keep different methods. Only calls in code the module itself
emits may count. This needs a small change where they are recorded (`MLIRGenImpl.h:22699`), before the cache.

### When an object is reused

Everything here must match:

- the compiler and the target;
- every option after it is resolved, with `tsconfig.json` and environment variables applied. An option nobody classified
  causes a rebuild;
- every file it read, by content, including `package.json` and handwritten `.d.ts` files;
- every file it looked for and did not find;
- the declarations of every module it reaches;
- the default library's static `.lib`, and every `--lib` file: their borrow facts decide what goes on the stack;
- its part of each whole-program step.

The cache is off with `--export` filters and `--embed-declarations=false`, where declarations are missing or incomplete, in
the cases delivery 1 leaves out, and when its folder cannot be written.

### Differences from the JIT cache's objects

| | JIT cache | Cached exe |
|---|---|---|
| CPU | this machine's | `--mcpu`, or the default |
| Start-up code | tslang calls each module's init function | a small generated object calls them, in today's order |
| Object emission | its own | `obj.cpp`, as now |
| Borrow facts of libraries | dropped when the program has imports | used, as now |
| Imports declared | what the program reaches | all of each module |

No object may depend on its place in the program, so the numbers of delivery 1 become the generated object here. Debug
information names the object file, which today has a random name; in the cache the name is fixed.

Options: `--exe-cache` (off by default at first) and `--exe-cache-dir=<folder>`.

### Same object, or same behaviour?

For the JIT cache you decided that a module's object must be the same whether its imports came from source or from
declarations. That does not hold today (#2626): in the 19 files, a comment-only edit changed 2 objects. This design keeps your
rule for executables, with #2626's case as a known exception until it is fixed.

## Needed first

- **#2628**: with `--opt`, a class that extends an imported class with a private method does not link. Without it
  the game cannot be built or measured this way.
- **PR 2625** merged, since it changes the same code.
- For delivery 2: #2626 or the exception above.

## Testing

Delivery 1:

- The multi-module exe tests at 1, 4 and 16 jobs: same output, errors and warnings, and the same objects 20 times over.
- `object-start-order` and `exe-imports` at each job count. Errors in two modules at once.
- The 19 files clean in under 6 s at 8 jobs, with the link. Peak memory reported.

Delivery 2:

- The same tests with the cache empty and filled.
- One test per line of "When an object is reused": change only that, and check exactly which modules compile. Also a changed
  base class and default value, the first call of a method added, the last call removed, an import added and removed, and a
  shared library import added deep in the program.
- After each edit in a random series, the rebuilt program is compared with a clean build of the same source.
- A build killed midway, and two builds of one program at once.
- A body edit in the 19 files in under 3 s, with the link.

Windows and Linux, x64. Each other target gets one parallel build in CI.

## Decisions (2026-12-28)

- Parallel builds come first, alone; the cache follows.
- "Same objects" stays the rule, with #2626's case as a known exception until it is fixed.
- The order of the later deliveries stays as listed. If that game's own build is the goal, move delivery 4 before the
  cache.
