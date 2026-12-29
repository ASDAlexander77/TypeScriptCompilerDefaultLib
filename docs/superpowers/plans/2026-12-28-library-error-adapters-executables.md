# Error Adapters from the Default Library: Executables Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** carried out, merged as [TypeScriptCompiler#2644](https://github.com/ASDAlexander77/TypeScriptCompiler/pull/2644). The boxes were not ticked.

**Goal:** `--emit=exe` takes the keys adapters of `Error` and its library subclasses from the static default library, so a program that throws no longer compiles the `any` support code.

**Architecture:** The compiler, building the default library, puts a versioned marker in it. Building a program, it reads the library's symbols before generating code. For a library Error class it then records the adapter's symbol name instead of generating the adapter, and the LLVM lowering declares that symbol where the type descriptor takes its address.

**Tech Stack:** C++20, MLIR/LLVM, CMake/CTest (`cmake -P` scripts), tslang.

**Spec:** `docs/superpowers/specs/2026-12-28-library-error-adapters-design.md` (delivery 1)

## Global Constraints

- All code changes are in TypeScriptCompiler. The default library's source does not change; it is only rebuilt.
- Paths below are relative to the compiler repository. Line numbers are from v0.0-pre-alpha171: find code by name.
- Only classes the default library declares that are `Error` or derive from it. Never "the library has that name".
- Only gc, rc and none. Never with `--atomic-rc`, `--no-default-lib`, `-mm=own` or the shared default library.
- When anything is missing (marker, one adapter, the file), generate as today, silently.
- `--default-lib-adapters=auto|on|off`, default `auto`. In this delivery `auto` is on for `--emit=exe` only.
- JIT and object-file behaviour must not change under `auto`.
- Executables of the four programs in Task 5 grow by at most 5%.
- Work in a worktree of the compiler, not in its main checkout.
- Commit on the feature branch only if the person running this plan has said commits are wanted. Never push.

## Review Focus

- A program with a class of its own that has `valueOf`, written to an error's number field through `any`: the same TypeError as with `off` (Task 4).
- A program that merges members into the library's `Error` (`interface Error { code?: number }`): the same keys as with `off` (Task 4).
- An error thrown in one module and caught as `any` in another: the same output, no duplicate or missing symbol (Task 4).
- A library with the marker but without one of the adapters: links and runs (Task 3).
- 32-bit Windows, where a symbol in the library has a leading `_`: adapters are found, not silently generated (Task 3).

## Files

| File | Change |
|---|---|
| `tslang/lib/TypeScript/MLIRGenCast.cpp` | number helper; marker request; early return for library adapters |
| `tslang/lib/TypeScript/MLIRGenImpl.h` | declarations of the new members |
| `tslang/include/TypeScript/MLIRLogic/MLIRGenStore.h` | `ClassInfo::fromDefaultLib` |
| `tslang/lib/TypeScript/MLIRGenClasses.cpp` | sets it |
| `tslang/lib/TypeScript/LowerToLLVM.cpp` | emits the marker; declares library adapters |
| `tslang/include/TypeScript/Defines.h` | constants |
| `tslang/include/TypeScript/DataStructs.h` | `CompileOptions` fields |
| `tslang/tslang/defaultlibadapters.cpp` (new, add to that folder's `CMakeLists.txt`) | reads the library's symbols |
| `tslang/tslang/tslang.cpp`, `opts.cpp` | the option and the call |
| `tslang/test/tester/error-adapters/*.ts`, `error-adapters-defaultlib.cmake` (new), `CMakeLists.txt` | tests |
| `docs/compile-time-work.md`, `docs/whats-new.md` | documentation |

## Setup

Create a worktree of the compiler from freshly fetched `origin/main`, on branch `library-error-adapters`. A worktree has no `3rdParty`, so configure with the main checkout's:

```powershell
$P = "<compiler checkout>/3rdParty/llvm/x64/release/lib/cmake"
cmake -S tslang -B __build/rel -G "Visual Studio 18 2026" -A x64 -DCMAKE_BUILD_TYPE=Release -Wno-dev "-DMLIR_DIR=$P/mlir" "-DLLVM_DIR=$P/llvm" "-DClang_DIR=$P/clang" "-DBDWgc_DIR=<compiler checkout>/3rdParty/gc/x64/release/lib/cmake/bdwgc" "-DTSLANG_GC_SHARED_PREFIX=<compiler checkout>/3rdParty/gcdll/x64/release"
cmake --build __build/rel --config Release -j 8
```

`GC_LIB_PATH`, `TSLANG_LIB_PATH` and `DEFAULT_LIB_PATH` may be set machine-wide to an installed release. Clear them in every shell used here, or the wrong libraries are linked. Build the default library in a worktree of its own (`build.bat release <model>`): the build deletes its output folder first.

`opt`, `llc` and `llvm-nm` are in `<compiler checkout>\3rdParty\llvm\x64\release\bin`.

---

### Task 1: Prove the library's adapters are safe under rc

No product code. This is a gate: the measurements so far are gc only.

**Files:** none in the repository; scripts go in a temporary folder.

- [ ] **Step 1: Write the program** `rc_loop.ts`, with N as a constant. It must read, enumerate and keep errors:

```ts
const N = 10000;
function main() {
    let kept: any = undefined; let total = 0;
    for (let i = 0; i < N; i++) {
        try { throw new RangeError("e" + i); }
        catch (e: any) {
            const text: string = e["message"]; total += text.length;
            for (const k in e) total += k.length;
            if ("name" in e) total++;
            if (i % 1000 == 0) kept = e;
        }
    }
    console.log(total, kept["message"]); console.log("ALL DONE");
}
```

- [ ] **Step 2: Build it twice under `-mm=rc`, for N = 10000 and N = 200000.** "Normal" is `--emit=llvm --opt_level=0 --entry-point`, then `opt -O3`, `llc -filetype=obj` and a link with the rc static library. "Library" is the same, except that before `opt` each `define` whose name matches `^\.any_keys_\d+<!ts\.class<\w*Error,` is replaced by a `declare` with the same type (drop linkage, comdat and personality), and `globaldce` is run.

- [ ] **Step 3: Compare.** Record the output and the peak working set (`PeakWorkingSet64`) of the four programs.
Expected: "library" prints what "normal" prints, exits 0, and at each N its peak is within 5% of "normal".

- [ ] **Step 4: Decide.** If it passes, note the numbers for Task 5. If it crashes or grows, **stop and report**: section 4 of the design is wrong for rc, and the later tasks must not be started for rc.

---

### Task 2: Adapters read numbers without asking any class

Without this, linking the library's adapters adds about 115 KB: `<number>key` uses `.unbox_vo2_o`, which names `Date` and keeps its formatting code.

**Files:**
- Modify: `tslang/lib/TypeScript/MLIRGenCast.cpp` (`makeAnyKeysAdapter`, `mlirGenAnyKey`; the six `<number>key` / `<number>value` in their sources, and `writeOf`)
- Test: `tslang/test/tester/error-adapters/adapter_numbers.ts`, `tslang/test/tester/error-adapters-numbers.cmake`

**Interfaces:**
- Produces: the source helper `__key_number<TKeyNumber>(k: any): number` (symbol `.key_number<...>`), made with `ensureSourceHelper(location, "key_number", ANY_KEY_NUMBER_SOURCE, genContext)`.

- [ ] **Step 1: Write the failing test.** `adapter_numbers.ts` boxes an object with a number field into `any`, writes the field, reads a tuple by a number key and an array by an integer key, sets an array's `length` through `any`, and prints each result. The script runs `tslang --emit=llvm --opt_level=0 -mm=gc` with the default library (skipping as `borrow-facts-defaultlib.cmake` does), takes the bodies of all functions named `.any_keys_*` and `.any_key<*`, and fails if one contains `.unbox_vo`. Register it as `test-error-adapters-numbers-defaultlib`: CI's library jobs select tests by `defaultlib`.

- [ ] **Step 2: Run it.** `ctest --test-dir __build/rel -C Release -R error-adapters-numbers --output-on-failure`. Expected: FAIL, naming `.unbox_vo2_o`.

- [ ] **Step 3: Add the helper.** One `if (typeof k == "<kind>") return k;` for each of `number`, `s32`, `s64`, `u32`, `u64` (the kinds of `anyKeyIsNumberSource` and `anyKeyValueKind`), then `return NaN;`. Narrowing by `typeof` calls no unboxing helper; this was checked on alpha171.

- [ ] **Step 4: Use it** for all six conversions, and in `writeOf` for a field whose type is `NumberType` and not optional (`place = __key_number(value)`). Ensure the helper before the adapter's source is parsed. Do **not** switch the unboxing off with a flag while an adapter is made: other helpers are instantiated at that time and would get a different body under the same name.

- [ ] **Step 5: Run** the new test and `ctest ... -R "any|keys|members-table"`. Expected: PASS.

- [ ] **Step 6: Measure the size.** Rebuild the release gc library with this compiler. Build a program with one `throw` in the two ways of Task 1 Step 2, under gc, with the same linker flags (`-opt:ref`, `-opt:noicf`). Expected: "library" at most 5% larger. If not, compare the two `-lldmap` files, name the helper that still reaches `Date` or another large class, and **stop and report** before Task 3.

- [ ] **Step 7: Commit** (if wanted): `Keys adapters read a number without asking the classes with valueOf`

---

### Task 3: The marker, and taking the adapters

**Files:**
- Create: `tslang/tslang/defaultlibadapters.cpp`, `tslang/test/tester/error-adapters-defaultlib.cmake`, `tslang/test/tester/error-adapters/throw.ts`, `indexer.ts`, `map.ts`
- Modify: the other files in the table above

**Interfaces:**
- Produces, in `Defines.h`:
  - `ANY_KEYS_CONTRACT_VERSION` = `1`, with a comment: raise it when an adapter's signature, an `ANY_KEYS_OP_*` number, the layout of a box, or the ownership of an adapter's result changes
  - `SHARED_LIB_KEYS_CONTRACT` = `"__tskeys_contract_"`; the marker is that plus the version
  - `SHARED_LIB_KEYS_CONTRACT_ATTR_NAME` = `"ts.keys_contract"`
  - `ANY_KEYS_LIBRARY_ADAPTERS_ATTR_NAME` = `"ts.any_keys_library_adapters"`, a dictionary from type hash to symbol, shaped like `ANY_KEYS_ADAPTERS_ATTR_NAME`
- Produces, in `CompileOptions`: `llvm::StringSet<> libraryKeysAdapters` (use `std::set<std::string>` if the header cannot take `StringSet`); empty means generate
- Produces: `void readLibraryKeysAdapters(CompileOptions &compileOptions)`; `bool ClassInfo::fromDefaultLib`; `std::string MLIRGenImpl::anyKeysAdapterSymbolName(mlir::Type type)`; `bool MLIRGenImpl::takeLibraryKeysAdapter(mlir::Type type)`

- [ ] **Step 1: Write the failing tests.** The three programs are the first three of the design's table. The script takes `MM` and `CASE`, finds the library as `borrow-facts-defaultlib.cmake` does, and prints `SKIPPED:` if there is none or it has no marker. Its cases:
  - `ir`: `--emit=llvm --default-lib-adapters=on` of `throw.ts` and `indexer.ts` has no `define` of `.any_keys_`, `.any_string`, `.any_key<` or `.unbox`, and has `declare` of `.any_keys_` for `Error` or `RangeError`; with `off` it has the `define`.
  - `run`: each program built as an executable with `auto` and with `off` prints the same.
  - `no-marker`: a copy of the library folder whose static library has the marker renamed (`llvm-objcopy --redefine-sym`, from `LLVM_TOOLS_BINARY_DIR`; it renames in a whole `.lib`) gives, with `on`, the `define`, and an executable that runs.
  - `missing-one`: the same with only RangeError's adapter renamed: `indexer.ts` still builds and runs, and generates RangeError's.
  - `jit-unchanged`: `--emit=jit` of `throw.ts` runs, and `--emit=obj` under `auto` still defines `.any_keys_`.

  Register `test-error-adapters-<case>-<mm>-defaultlib` for gc, rc and none, outside Debug-CRT trees as `test-borrow-facts-defaultlib` is.

- [ ] **Step 2: Run them** with a library built by the Task 2 compiler. Expected: `ir` FAILS with an unknown option.

- [ ] **Step 3: Emit the marker.** When MLIRGen **defines** (`!isDeclaration`) the class `Error` from a module compiled under `--no-default-lib` and the model is not own, set `SHARED_LIB_KEYS_CONTRACT_ATTR_NAME` to `[name, ""]` once, and make the default library's adapters for `Error` and each class derived from it (`ensureAnyKeysAdapter`), so they do not depend on what the library happens to box. Lower it with a further call of `emitBorrowFacts(m, SHARED_LIB_KEYS_CONTRACT_ATTR_NAME)`. Not "is exported": the static library is built with `--export=none`. A user's own `Error` under `--no-default-lib` gets a harmless marker; no program reads it.

- [ ] **Step 4: Rebuild the library and look.** `llvm-nm --defined-only` on the static library, for gc, rc and none, release: one `__tskeys_contract_1`, and an `.any_keys_` symbol for each Error class in `core.ts`. For own: no marker.

- [ ] **Step 5: Add the option and the reader.** `readLibraryKeysAdapters` runs right after `readBorrowFacts` in `tslang.cpp`, before the JIT branch and before `importOptions` is copied, so imported modules decide the same way.
  - It returns at once for the exclusions in Global Constraints, for `off`, and for `auto` unless `emitAction == Action::BuildExe`.
  - `on` with `--emit=jit` or `--emit=dll` is an error: `--default-lib-adapters=on is not supported with --emit=jit` (or `dll`).
  - The file is `staticDefaultLibFactsFile(getDefaultLibBinary(/*shared=*/false, ...))`; move the first out of `static`.
  - On 32-bit Windows, drop one leading `_` from each name.
  - Fill the set with names starting `.any_keys_` only if the marker of this version is there.

- [ ] **Step 6: Mark the classes.** `ClassInfo::fromDefaultLib` is true when the class's declaration is generated while `isGeneratingDefaultLib()` and `isDeclaration`. Members a program merges in (`interface Error { code?: number }`) are not keys of the class today (alpha171: 3 keys, `"code" in e` false), so they need no rule; `merged.ts` in Task 4 pins it.

- [ ] **Step 7: Take the adapter.** `anyKeysAdapterSymbolName` gives `.any_keys_<hashOfType>` + `<` + `appendTypeToSymbolName` + `>`. In the class branch of the generator, `assert` that it equals the generated instance's name, so the two cannot drift. `takeLibraryKeysAdapter` is true for a class type that is `fromDefaultLib`, is `Error` or has it as a base, and whose name is in `libraryKeysAdapters`. `makeAnyKeysAdapter` calls it right after `typeOfBaseType`, records the name in `ANY_KEYS_LIBRARY_ADAPTERS_ATTR_NAME` and returns. No `ts.Func` is made: SymbolDCE would erase it.

- [ ] **Step 8: Declare it.** Where `LowerToLLVM.cpp` asks `anyAdapterNameOf` for the keys adapter (`TypeDescriptorOpLowering`, `CreateBoundFunctionOpLowering`) and gets nothing, look in the new attribute; if found, create an external `LLVM::LLVMFuncOp` of that name at module level unless one exists, and return the name. Only its address is used, so its type is `void ()`.

- [ ] **Step 9: Run** `ctest ... -R error-adapters`. Expected: PASS, none skipped.

- [ ] **Step 10: Check 32-bit.** Build the x86 library (`TSLANG_ARCH=x86`) and run `ir` with `-mtriple=i686-pc-windows-msvc`. Expected: declared, not defined. If there is no x86 toolchain, say so in the report.

- [ ] **Step 11: Commit** (if wanted): `An executable takes the Error classes' keys adapters from the default library`

---

### Task 4: Behaviour is the same with and without

**Files:**
- Create: in `tslang/test/tester/error-adapters/`: `every_error.ts`, `subclass.ts`, `valueof.ts`, `merged.ts`, `import_main.ts`, `import_lib.ts`, `rc_loop.ts`
- Modify: `error-adapters-defaultlib.cmake`, `CMakeLists.txt`

**Interfaces:**
- Consumes: the script and its `run` case from Task 3, which builds with `auto` and with `off` and compares.

- [ ] **Step 1: Write the programs.** Each prints every result, and `ALL DONE` last:
  - `every_error.ts`: for each Error class of `core.d.ts`, throw, catch as `any`, then `e["name"]`, `e["message"]`, a missing key, `"message" in e`, `"nope" in e`, `for...in`, `Object.keys(e).length`, write `message`, write a string to `line` (TypeError), write a missing key (TypeError), call `e.toString()`, and `console.log(e)`.
  - `subclass.ts`: `class MyError extends Error` with a field `code` and its own `toString`; caught as `any`, read by key, enumerated, printed.
  - `valueof.ts`: a program class with `valueOf(): number`, written to `e["line"]` through `any`: TypeError caught and printed; and `<number>` of an `any` holding it.
  - `merged.ts`: `interface Error { code?: number }`, then the keys and `e["code"]` of a caught error. Today `code` is not a key: 3 keys, `"code" in e` is false.
  - `import_lib.ts` throws a TypeError and exports a function catching one as `any`; `import_main.ts` catches the first and passes one to the second.
  - `rc_loop.ts`: Task 1's program.

- [ ] **Step 2: Register** them under the `run` case for gc, rc and none, at `--opt_level=0` and `--opt --opt_level=3`. For `rc_loop.ts` under rc, also require the count of live blocks or the peak memory at N = 200000 to be within 5% of the `off` build.

- [ ] **Step 3: Run** `ctest ... -R error-adapters`. Expected: PASS. For a difference, fix `takeLibraryKeysAdapter` or the marker's contents; do not adjust the expected output, since `off` is the reference.

- [ ] **Step 4: Debug.** Build the debug library (`build.bat debug gc`) and run `every_error.ts` and `subclass.ts` with `--di --opt_level=0`, `auto` against `off`. Expected: the same output.

- [ ] **Step 5: Commit** (if wanted): `Tests: errors behave the same with the library's keys adapters and with generated ones`

---

### Task 5: Acceptance and documentation

**Files:**
- Modify: `docs/compile-time-work.md` (a new section), `docs/whats-new.md`

- [ ] **Step 1: Measure** the whole compiler (`--emit=exe --opt --opt_level=3`, best of 5, quiet machine), `auto` against `off`, for `throw.ts`, `indexer.ts`, `map.ts` and `every_error.ts`: time, IR lines and executable size. Expected: `throw.ts` under 0.25 s before linking (`--mlir-timing`, as the design's 0.56 s was measured), no executable more than 5% larger.

- [ ] **Step 2: Run the suites.** The compiler's: `ctest --test-dir __build/rel -C Release -j 8`. The library's: `tests.ps1` for gc, rc and none against the new compiler and library, once as is and once with `off`. The script has no parameter for compiler options: for the second run, add `--default-lib-adapters=off` to `$OPTIONS_ARGS` in the library worktree's copy, and do not keep that edit. Expected: no failure that `origin/main` does not also have; run a failing test there before calling it old.

- [ ] **Step 3: Linux.** Build both and run `ctest -R defaultlib` in the CI's Linux environment or WSL. There the static library is a linker script naming `libTypeScriptDefaultLibCore.a`; the `ir` test shows whether it was read. If this cannot be run locally, say so: it is then checked by CI.

- [ ] **Step 4: Document.** In `compile-time-work.md`: the chain, what is taken, the contract version and when to raise it, the option, and the measured table. In `whats-new.md`: one entry that says the default library has to be rebuilt to benefit.

- [ ] **Step 5: Commit** (if wanted): `Docs: keys adapters taken from the default library`

## Not in this plan

The JIT, `--jit-native` and documenting `on` for object files (deliveries 2 and 3), and the `.unbox_vo<N>` name clash, which is a separate task.
