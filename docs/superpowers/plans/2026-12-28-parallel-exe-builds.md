# Parallel Exe Builds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** carried out, merged as [TypeScriptCompiler#2653](https://github.com/ASDAlexander77/TypeScriptCompiler/pull/2653). The boxes were not ticked.

**Goal:** `tslang --emit=exe` compiles a program and the `.ts` modules it imports at the same time, with the same result as today.

**Architecture:** Two stages on one thread pool: generate every module's MLIR, then turn each into an object. The steps that look at the whole program run between them on one thread, as now. A quick scan of the import statements lets the imports start before the program's own module is generated. Each module's messages are held and printed in today's order.

**Tech Stack:** C++17, LLVM/MLIR 23.1.6 (`llvm::StdThreadPool`, `mlir::MLIRContext::setThreadPool`), CMake/CTest.

**Spec:** `docs/superpowers/specs/2026-12-28-cached-exe-builds-design.md`, delivery 1 only.

## Global Constraints

- All changes are in TypeScriptCompiler. Paths are relative to its `tslang/` folder; line numbers are from main at 7c0eb55e0, so find code by name.
- Only `--emit=exe` with `-mm=gc`, `rc` or `none`. An import cycle, a program from stdin, `--obj`, `--emit=dll`, `-mm=own` and `--split-dwarf-output` keep today's route, unchanged.
- No cache and no saved files. That is delivery 2.
- Same program as today: behaviour, exit code, errors and warnings in the same order, and the same objects whatever the job count.
- `--emit=obj` and the JIT behave as before.
- Option: `--jobs=<n>`. Default: all hardware threads. `--jobs=1` compiles one module at a time in today's order.
- Commit only if the person running this plan has said commits are wanted. Never push.
- Work in a worktree of the compiler, not in its main checkout.

## Review Focus

- The program and an import both have errors: only the program's are printed, as today (Task 4).
- An import that only appears in a type position, or that generation does not follow: its errors must not fail the build just because the scan found it (Task 4).
- A single-file program must not get slower because of the scan or the pool (Task 6).
- Two builds of the same program at once in one folder: both succeed (Task 5).
- A terminal still shows coloured errors, though they are held first (Task 1).

## Files

| File | Change |
|---|---|
| `include/TypeScript/DataStructs.h` | `CompileOptions::messages`, `messageStream()`, `sharesParses` |
| `tslang/heldmessages.h`, `.cpp` (new) | a stream that holds a module's messages; printing them in order |
| `tslang/importscan.h`, `.cpp` (new) | the import scan, moved out of `jitcache.cpp` |
| `tslang/programbuild.h`, `.cpp` (new) | the parallel build: generate, whole-program steps, finish |
| `tslang/tslang.cpp` | `--jobs`; calls the parallel build; per-module functions without shared state |
| `tslang/obj.cpp`, `transform.cpp`, `compile.cpp`, `utils.cpp`, `gpu.cpp`, `lib/TypeScript/MLIRGenImpl.h` | messages go to `messageStream()` |
| `lib/TypeScript/MLIRGenModule.cpp` | `usesParsePool` reads `sharesParses` |
| `test/tester/exe-jobs.cmake`, `exe-jobs/` (new), `asm-error.cmake` (new), `CMakeLists.txt` | tests |
| `docs/running.md`, `docs/whats-new.md`, `docs/compile-time-work.md` | documentation |

## Setup

Use a new worktree of the compiler from freshly fetched `origin/main`, branch `parallel-exe-builds`. The branch `library-error-adapters` changes `tslang.cpp`, `DataStructs.h` and `test/tester/CMakeLists.txt` too: start after it is merged if that is near, otherwise expect small conflicts.

Configure and build as in `2026-12-28-library-error-adapters-executables.md`, section Setup. Clear `GC_LIB_PATH`, `TSLANG_LIB_PATH` and `DEFAULT_LIB_PATH` in every shell. Keep a build of the unchanged `origin/main` as `__build/base`: several steps compare with it.

Check #2628 and #2633 first. #2628 (a private method of an imported base class) stops a real program from linking. If #2633 (an assembler error does not fail the compile) is already fixed, Task 1 keeps that fix and only redirects its output.

---

### Task 1: Each module's messages go to a stream of its own

**Files:**
- Create: `tslang/heldmessages.h`, `tslang/heldmessages.cpp`, `test/tester/asm-error.cmake`
- Modify: `DataStructs.h`, `compile.cpp`, `transform.cpp`, `obj.cpp`, `utils.cpp` (`getOutputStream`), `gpu.cpp` (three places), `lib/TypeScript/MLIRGenImpl.h` (`sourceMgrHandler`)

**Interfaces:**
- Produces:
  ```cpp
  // DataStructs.h, CompileOptions
  llvm::raw_ostream *messages = nullptr;           // null: stderr
  llvm::raw_ostream &messageStream() const;

  // heldmessages.h
  class HeldMessages : public llvm::raw_ostream;   // has_colors() is what llvm::errs() says; std::string take()

  // One stream for each of `count` modules, printed to stderr in order as soon as every earlier one is finished.
  class OrderedMessages {
  public:
      explicit OrderedMessages(size_t count);
      llvm::raw_ostream &stream(size_t index);
      void finished(size_t index, int error);      // safe from any thread
      bool wanted(size_t index) const;             // false once an earlier module failed
      int error() const;                           // the first failed module's, in order; 0 if none
  };
  ```

- [ ] **Step 1: Write the failing test** `test-asm-error` (`asm-error.cmake`): for a program with `inline_asm("bogus", "")`, `--emit=obj` and `--emit=exe` print `invalid instruction mnemonic 'bogus'`, exit non-zero, and leave no output file. A second case has the instruction in an imported module.
- [ ] **Step 2: Run it.** `ctest -R test-asm-error -V`. Expected: FAIL, exit code 0 (#2633).
- [ ] **Step 3: Set `LLCDiagnosticHandler` on the module's own context** (`llvmContext` in `dumpObjOrAssembly`, not `Context`) and give it the message stream. When it saw an error, return 1 before `FDOut->keep()`. Remove the unused `Context`.
- [ ] **Step 4: Run it.** Expected: PASS.
- [ ] **Step 5: Add `messages`** and send every message about a module to `messageStream()`: the `llvm::errs()` calls of `obj.cpp`, `compile.cpp`, `getOutputStream` and `gpu.cpp`, both `verifyModule` calls, the diagnostic handler of generation, and the one of `runMLIRPasses`. `heldPassDiagnostics` stays as the JIT uses it. Debug and statistics output stays on stderr.
- [ ] **Step 6: Write `HeldMessages` and `OrderedMessages`.** An unwanted module's messages are dropped. After a failure, messages up to and including the failed module are printed, and nothing later.
- [ ] **Step 7: Check nothing changed.** With `messages` null everywhere, run `ctest -j 8`. Expected: the same failures as `__build/base`, if any.
- [ ] **Step 8: Commit:** `Messages of a module go to a stream of its own; an assembler error fails the compile (#2633)`

### Task 2: The import scan and shared parses work outside the JIT cache

**Files:**
- Create: `tslang/importscan.h`, `tslang/importscan.cpp`
- Modify: `jitcache.cpp` (`JitUnitBuilder::scanImports` calls it), `DataStructs.h`, `MLIRGenModule.cpp` (`usesParsePool`)

**Interfaces:**
- Produces:
  ```cpp
  struct ImportScan {
      std::map<std::string, std::vector<std::string>> graph;   // canonical path -> its direct imports
      std::vector<std::string> files;                          // without the program, the biggest first
      bool cycle = false;                                      // then `files` is empty
  };
  // The files are read on the pool, in `group`. Does not wait for other work on the pool.
  ImportScan scanImports(const std::string &mainPath, const CompileOptions &, llvm::ThreadPoolInterface &);
  std::string canonicalPath(llvm::StringRef path);             // moved from jitcache.cpp
  ```
- `CompileOptions::sharesParses` (default false). The JIT cache sets it where it sets `jitCache`.

- [ ] **Step 1: Move the code.** Use an `llvm::ThreadPoolTaskGroup`, so that `wait` waits for the scan only.
- [ ] **Step 2: Run the JIT cache's tests.** `ctest -R "jit-cache|parse-pool|parse-once|finished-decls|predeclare" -j 8`. Expected: all pass.
- [ ] **Step 3: Commit:** `The JIT cache's import scan and shared parses are usable by other builds`

### Task 3: Finish one module without shared state

Behaviour stays as it is; this only makes Task 4 possible.

**Files:**
- Modify: `tslang.cpp`, `obj.cpp`

**Interfaces:**
- Produces:
  ```cpp
  struct FinishedModule { std::string object; std::string declarations; };
  // passes, LLVM and object of one generated import; `order` is its place among the program's imports
  int finishImportedModule(int argc, char **argv, GeneratedImport &entry, size_t order, FinishedModule &finished);
  // what dumpObjOrAssembly sets for the whole process: called once, before the first module is finished
  void prepareCodeGeneration();
  ```

- [ ] **Step 1: Split `finishImportedModules`.** The loop keeps the `own` facts and the `--obj` check; the rest is `finishImportedModule`. The constructor order is `min(FIRST_IMPORT_CONSTRUCTOR_ORDER + order, PROGRAM_CONSTRUCTOR_ORDER - 1)`. Remove the static counter. `compileImportedModules` passes its loop index, so numbers stay as they are.
- [ ] **Step 2: Move the process-wide settings** out of `dumpObjOrAssembly` into `prepareCodeGeneration`: `InitializeNativeTarget`, `InitializeNativeTargetAsmPrinter`, and `wasm-enable-eh` for a wasm target.
- [ ] **Step 3: Remove a module's temporary object when the build fails.** Today it stays in the temp folder.
- [ ] **Step 4: Test.** `ctest -R "exe-imports|object-start-order|read-elsewhere|unread-virtual|own-exe" -j 8`. Expected: all pass.
- [ ] **Step 5: Commit:** `An imported module is finished without state shared between modules`

### Task 4: Build the modules at the same time

**Files:**
- Create: `tslang/programbuild.h`, `tslang/programbuild.cpp`, `test/tester/exe-jobs.cmake`, `test/tester/exe-jobs/*.ts`
- Modify: `tslang.cpp`, `test/tester/CMakeLists.txt`

**Interfaces:**
- Consumes: everything Tasks 1-3 produce.
- Produces: `--jobs=<n>` and the hidden `--keep-objects=<dir>`, which writes each module's object as `<place>_<file name>.obj` (`.o`); the program's place is after its imports.
  ```cpp
  bool buildsInParallel(const CompileOptions &);   // the cases of Global Constraints
  int buildProgram(int argc, char **argv, const CompileOptions &options);
  ```

- [ ] **Step 1: Write the test program** `exe-jobs/`: a main file and 8 modules, three levels deep. It has a module imported by two others, top-level code in each module that prints its name, a class whose subclass is in another module and is read by key through `any`, a method no module calls, a generic used in two modules, and one warning in each of two modules.
- [ ] **Step 2: Write the failing tests** `test-exe-jobs-<model>` for gc, rc and none. For each of `--jobs=1`, `4` and `16`:
  - the build succeeds, and the program's output is the expected text;
  - the build's stderr is the same text each time;
  - the objects from `--keep-objects` are byte-identical to those of `--jobs=1`, with and without `--opt`.
- [ ] **Step 3: Write the failing error tests** `test-exe-jobs-errors`, each at 1 and 16 jobs, comparing stderr and the exit code:
  - errors in two imports: only the first one's, in import order;
  - an error in the program and one in an import: only the program's;
  - an assembler error in one import and a warning from an earlier one: both, in that order;
  - a file the scan finds but generation does not follow, containing an error: the build succeeds.
- [ ] **Step 4: Run them.** Expected: FAIL, unknown argument `--jobs`.
- [ ] **Step 5: Implement `buildProgram`:**
  1. Make one pool of `--jobs` threads. Each module's context calls `disableMultithreading()` and gets no pool: a module uses one thread. (Corrected after Task 3's review: with the shared pool, a module that waits for MLIR's own loop would run another queued module inside itself. Threads inside a module gain at most a few tenths of a second.) A program of a single module keeps its context's threads, as today.
  2. Put the program's generation on the pool first, then the scan. Generate each scanned file, the biggest first, with `sharesParses` on. `--jobs=1` does not scan.
  3. When the program is generated, its `sourceImports` give the modules and their order. Drop what the scan found beyond it, with its messages. Generate what the scan missed. If the program failed, print only its messages and stop. If it has an import cycle, drop everything and use today's route.
  4. Run today's whole-program steps on this thread, in today's order: `generateReadElsewhere`, `collectFunctionsUsedOutside` (from PR 2632: over every module, before any module's passes; `functionsUsedOutside` is set on each), then `planUnreadVirtualSlotsOfProgram`. The modules one round of `generateReadElsewhere` generates again do not depend on each other: they go on the pool.
  5. Finish all modules on the pool, the program too, the biggest source first. Free each module's MLIR as soon as its object is written.
  6. Link with the objects in today's order.

  Both stages use `OrderedMessages`: program then imports when generating, imports then program when finishing. A module that is not `wanted` any more is not started.
- [ ] **Step 6: Run the new tests.** Expected: PASS.
- [ ] **Step 7: Compare with `__build/base`** by hand: the program's output and stderr of `exe-jobs`, `exe_imports` and `object_start_order` are the same, and each executable's size is the same.
- [ ] **Step 8: Commit:** `--emit=exe compiles a program's modules at the same time (--jobs)`

### Task 5: Hunt for races

**Files:**
- Modify: `test/tester/CMakeLists.txt`; product code only for what is found

- [ ] **Step 1: Repeat.** Build `exe-jobs` 20 times at `--jobs=16` for each model, with `--opt`, comparing all objects with the first build. Then two builds of it at once in one folder, 10 times. Expected: no difference and no failure. CI keeps 3 repeats, as `test-exe-jobs-repeat`.
- [ ] **Step 2: The same with a real program** of 19 files (on a copy), 5 times.
- [ ] **Step 3: Whole suite.** `ctest -j 8`. Expected: no failure that `__build/base` does not have. Then the default library's `tests.ps1` for gc, rc and none.
- [ ] **Step 4: Linux.** The new tests, `exe-imports` and the default library tests, in WSL or CI.
- [ ] **Step 5: Other targets.** One build of `exe-jobs` at `--jobs=4` for each target CI links: x86, wasm32, and those it cross-compiles. For wasm32, one program that starts a thread in an imported module: its memory must still be shared.
- [ ] **Step 6: Commit** the tests and any fix.

### Task 6: Measure and document

**Files:**
- Modify: `docs/running.md`, `docs/whats-new.md`, `docs/compile-time-work.md`

- [ ] **Step 1: Measure** on a quiet machine, best of 3, against `__build/base`: a single-file program, a real program's 19 files and its 77 files, at 1, 4, 8 and 16 jobs, `-O3`, gc. For each: time, time without the link, and peak memory.

  | | Expected |
  |---|---|
  | single file | at most 3% slower |
  | 19 files, 8 jobs, with the link | under 6 s (22 s today) |
  | 77 files, 16 jobs | about 20 to 30 s (over 200 s today) |
  | `--jobs=1` | no slower than today by more than 10% |

  If a target is missed, find out where the time goes (`--mlir-timing`) and report it. Do not change a target.
- [ ] **Step 2: Peak memory.** Report it next to today's. If 16 jobs need more than twice as much, say so in `running.md` next to `--jobs`.
- [ ] **Step 3: Document.** `running.md`: `--jobs`, its default, the `tsconfig.json` form (`"tslang": { "jobs": 8 }`), and that dumps such as `--mlir-print-ir-after-all` are readable only with `--jobs=1`. `whats-new.md`: one entry with the measured numbers. `compile-time-work.md`: the two stages, why the scan is needed, and the table.
- [ ] **Step 4: Commit:** `Docs: parallel executable builds`

## Not in this plan

The cache (delivery 2), `-mm=own` (3) and CMake projects (4). Making one large module faster: the largest module alone limits how fast the 77 files can get.
