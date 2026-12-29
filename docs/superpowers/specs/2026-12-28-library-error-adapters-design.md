# Take the Error classes' keys adapters from the default library

Status: approved. Delivery 1, executables, is built ([TypeScriptCompiler#2644](https://github.com/ASDAlexander77/TypeScriptCompiler/pull/2644)); the others are not. Most of the change is in TypeScriptCompiler; the default library needs
a rebuild and, for the JIT, an exports change. File references are to TypeScriptCompiler at v0.0-pre-alpha171.

## Why

A program with one `throw new Error("x")` compiles in 0.56 s, one that only prints in 0.16 s. Of the default
library's 270 tests, 139 compile the code responsible, and support code for `any` is 66% of all their LLVM IR.

The chain:

1. A thrown Error may be caught as `any`, so its exception record has a function that boxes it (`.eh.copy.box.*`).
2. The box's type descriptor names the class's keys adapter, `.any_keys_<hash><Error>`: `e["name"]`, `"name" in e`,
   `Object.keys(e)`. It is about 2,900 lines of IR.
3. The adapter uses the helpers that make text of an `any`, read its keys and unbox it.
4. Those throw TypeError and RangeError, whose adapters are as large and use the same helpers.

An indexer starts the same chain: its bounds check throws RangeError.

The default library already has these adapters, compiled, in its gc, rc and none builds.

### What declaring only the Error adapters does

Measured by hand on LLVM IR (release, gc, x64 Windows): the bodies of the Error classes' adapters were replaced with
declarations, unused code dropped, and the result linked with the shipped library. Every program printed the same as
its normal build. Times are `opt -O3` plus `llc`, not the whole compiler.

| Program | IR lines | Functions | opt + llc | Executable |
|---|---|---|---|---|
| one `throw` | 24,826 -> 464 | 52 -> 14 | 0.40 -> 0.04 s | 473 -> 587 KB |
| class with an indexer | 22,020 -> 1,436 | 55 -> 28 | 0.36 -> 0.08 s | 468 -> 585 KB |
| `Map<string, number>` | 28,944 -> 5,251 | 101 -> 72 | 0.50 -> 0.18 s | 486 -> 603 KB |
| reads keys of a caught `any` | 30,036 -> 23,628 | 60 -> 52 | 0.51 -> 0.43 s | 489 -> 496 KB |

The last row is the limit of this design: a program that itself reads an `any` by key still makes those helpers.

## Goals

- A program that throws, or has an indexer, but does not itself use `any` compiles none of the chain.
- The same behaviour and output as today, in gc, rc and none, debug and release.
- Three deliveries, each useful alone: executables, then the JIT, then object files.

## Non-goals

- Sharing `.any_string`, `.any_key`, `.any_invoke` or the `.unbox*` family (see "Later").
- `-mm=own`, which makes no adapters, and `--emit=dll`, which keeps generating them.
- Generating the methods of generic classes on demand: a separate cost.

## What would make this a failure

- A program that compiles but behaves differently: a key read that throws "the keys of the value ... are not known",
  a leak or a double free under rc.
- A link error with a library that was working before.
- Executables that grow by 100 KB.

## Approaches considered

- **A. Take them from the default library** (chosen). Largest saving; needs a contract with the library.
- **B. One adapter shared by Error and its subclasses.** Compiler only, but one adapter and every helper stay.
- **C. Make adapters only in programs that read an `any` by key.** Rejected: the read may be in another module or in
  the library, which the compiler does not see.

## Design

### 1. Which adapters are taken

A type's adapter is taken from the library when all of these hold; otherwise it is generated as today:

- the type is a class the default library declares, and is `Error` or derives from it;
- the program has not changed its members (declaration merging, `.dyn` members);
- the memory model is gc, rc or none, without `--atomic-rc` (the library's counts are not atomic) and without
  `--no-default-lib`;
- the library file defines the adapter's symbol and the contract marker of section 2.

It is a rule about types, **not** "the library has a function of that name". The same name does not mean the same
body: `.unbox_vo<N>` is named by how many classes have `valueOf`, not by which (see "A bug found on the way").

A program's own `class MyError extends Error` still gets its own adapter, and with it the chain.

### 2. The contract with the library

The library defines a marker symbol, `.any_keys_contract_<N>`. The compiler takes adapters only from a library with
the N it was built with. N is one constant in `Defines.h`, raised when the adapter's signature, its operation numbers
(`ANY_KEYS_OP_*`), the layout of a box, or what an adapter returns to its caller (ownership) changes.

Without it, a library from another compiler version could have the right names and a different meaning. It also
leaves out every library shipped so far, which avoids the size problem in section 5. The compiler makes the marker
in the module that defines the Error classes (not one that declares them) under `--no-default-lib`; no library source
changes. The test is not "exports them": the static library is built with `--export=none`. The marker is a plain
external global, made as `emitBorrowFacts` makes the borrow facts.

### 3. Finding them

After `prepareDefaultLib`, next to `readBorrowFacts`, the compiler reads the symbols of the library it will link
(`getDefaultLibBinary`, `staticDefaultLibFactsFile`, `Dump::definedSymbols`) and keeps the `.any_keys_` names and the
marker in `CompileOptions`. Reading all symbols of the release library took 0.025 s with `llvm-nm`, including
starting the process. Imported modules are compiled with a copy of the same options, so they decide the same way.

### 4. Declaring them

`makeAnyKeysAdapter` returns early for a type that qualifies. It parses no source and instantiates no generic: that is
where the front end's share of the time goes. It records the symbol in a module attribute of its own, next to
`ANY_KEYS_ADAPTERS_ATTR_NAME`.

`anyAdapterNameOf` in `LowerToLLVM.cpp` accepts a recorded name with no function in the module, and the external LLVM
declaration is made there, when the descriptor needs its address.

There is deliberately no `ts.Func` declaration. One would have to be private, and SymbolDCE erases a private function
that only a descriptor uses; the adapter would then be missing at run time with no compile error. It would also have
no body for `OwnedReturnConsumptionPass` to classify, which under rc can turn off releasing results for the whole
module. With no `ts.Func`, neither arises.

What remains to be true is that the library's adapters return an owned box under rc, as generated ones do. They come
from the same generator, but this has **not** been tested: all the measurements above are gc. Test it first; the rest
of rc rests on it.

The symbol's name must come from the code that names a specialization, not from a second copy of its format.

### 5. Executable size

The 115 KB is mostly `Date`. The library's adapters unbox numbers with `.unbox_vo2_o`, which asks `Date` for its
`valueOf`; that keeps `Date`'s vtable, and so its locale formatting and the C++ date parser.

An adapter unboxes a key or a value to a number after checking that it is one, so it needs no `valueOf`. The adapter
source is to use an unboxing that asks no class. This ships with contract 1, so the first library with the marker is
already the small one. Whether other helpers also reach `Date` is not known: measure the
size right after this change, before the rest of delivery 1, since the 5% limit below depends on it.

### 6. The switch

`--default-lib-adapters=auto|on|off`. `off` always generates, for diagnosis and as a way back. `auto` is the default
and means: on for `--emit=exe`, and for the JIT from delivery 2. `on` matters for object files (delivery 3).

## Deliveries

**1. Executables.** Sections 1 to 6. The compiler does the link, so it knows the library.

**2. The JIT.** The JIT loads the library's DLL, and on Windows that exports none of these names today: the build has
to export the adapters and the marker. Only those: exporting whatever has an adapter once grew the DLL by a third to a
half (`MLIRGenMemberTable.cpp`). A cached object already depends on the
DLL's content, so a changed DLL compiles it again; the switch and the contract number are added to the cache key
(`optionsKey` in `jitcache.cpp`).

`--jit-native` links the static library but shares cached objects with the in-memory JIT, which loads the DLL. So it
belongs here, not in delivery 1, and the key must also say which of the two libraries the adapters come from.
Otherwise an object made for one could run with the other. How `.so` files export these names has not been checked.

**3. Object files.** `--emit=obj` keeps generating by default, since the compiler cannot know what the object will be
linked with. `--default-lib-adapters=on` declares instead, and the build promises to link the static default library.
Without it the link fails with an undefined `.any_keys_...` symbol. This is what CMake builds would turn on.

## Acceptance

For each delivery, in gc, rc and none, debug and release, on Windows and Linux:

- One `throw` and an indexer program: no `.any_keys_`, `.any_string` or `.unbox` body in their LLVM IR.
- The compile time of the 4 programs above, whole compiler, before and after; the target is under 0.25 s for `throw`.
- Executables of those programs at most 5% larger than today.
- The compiler's and the library's test suites pass with `auto` and with `off`.
- New tests, each compared with `off`: every library Error class caught as `any` and read, written, enumerated and
  tested with `in`; an error thrown in one module and caught in another; a program's subclass of Error, including one
  overriding `toString`; a program class with `valueOf` written to an error's number field through `any`; a program
  that extends Error's declaration.
- Under rc: a loop that catches errors as `any` and reads their keys holds steady memory and frees nothing twice.
- A library with no marker, one with another N, and one missing a single adapter: generated, no error.
- For the JIT: an object cached with one library is not used with a changed one, nor between `--jit-native` and the
  in-memory JIT when their adapters come from different libraries.

An executable build drops virtual methods no module of the program calls (`planUnreadVirtualSlotsOfProgram`). It will
no longer see the calls inside these adapters. A class with a base outside the program's modules is not considered
closed, so subclasses of Error keep their methods; the `toString` test above checks it.

## Left to the builder

The spelling of attributes and helper names, where the marker is emitted, and how the static library's symbols are
passed through `CompileOptions`.

## Later

`.any_key<any>`, `.any_string<any>` and `.any_invoke<any>` come from fixed source and are in the library too. Sharing
them would help programs in the table's last row. Each needs its own check that nothing in it depends on the program.

## A bug found on the way

`.unbox_vo<N>_o<number>` has the same name in two modules that each have one class with `valueOf`, with different
bodies, and the linker keeps one. With `class A` in `a.ts` and `class B` in `b.ts`, `<number>` of an `any` holding a B
throws in the linked program (gc at -O0 and -O3, rc and none at -O3). It is independent of this design and should be
fixed separately, by naming the helper after the classes rather than their number.
