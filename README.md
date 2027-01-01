# TypeScriptCompilerDefaultLib

[![Tests](https://github.com/ASDAlexander77/TypeScriptCompilerDefaultLib/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ASDAlexander77/TypeScriptCompilerDefaultLib/actions/workflows/tests.yml)

Implementation of Default Core Library for TypeScript Compiler

Tests of `main`, run once a day, by memory model:

| | `gc` | `rc` | `none` | `own` |
|---|---|---|---|---|
| Windows | ![Windows gc](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Fwindows-gc.json) | ![Windows rc](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Fwindows-rc.json) | ![Windows none](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Fwindows-none.json) | ![Windows own](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Fwindows-own.json) |
| Ubuntu 24.04 | ![Ubuntu gc](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Flinux-gc.json) | ![Ubuntu rc](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Flinux-rc.json) | ![Ubuntu none](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Flinux-none.json) | ![Ubuntu own](https://img.shields.io/endpoint?url=https%3A%2F%2Fraw.githubusercontent.com%2FASDAlexander77%2FTypeScriptCompilerDefaultLib%2Fbadges%2Flinux-own.json) |

Each badge covers release and debug builds, compiled and under the JIT.

## Building

```
build.bat                  # x64, release and debug, all three memory models
build.bat release gc       # x64, just that one
```

Every build stages into one tree, `__build\defaultlib`, which a program takes with
`--default-lib-path=__build`. The binaries are split by target, as its LLVM triple names it
(arch, vendor, OS, environment), then by build mode, then by memory model:

```
__build\defaultlib\{lib,dll}\<arch>\<vendor>\<os>\<env>\<debug|release>\<gc|rc|none>\
  e.g. lib\x86_64\pc\windows\msvc\release\gc\TypeScriptDefaultLib.lib
       lib\aarch64\unknown\linux\android\release\gc\libTypeScriptDefaultLib.a
__build\defaultlib\*.d.ts, generics\ ...   (the declarations, shared by every build)
```

The scripts do not spell these folders out: they ask the compiler, which looks the library up
the same way (`tslang --print-default-lib-dir=<lib|dll> [-mtriple=...] [--di] -mm=<model>`).

For 32-bit Windows, set `TSLANG_ARCH=x86` before calling `build.bat` (it is an
environment variable, not a positional argument, the same idiom as `TSLANG_TOOLCHAIN`):

```
set TSLANG_ARCH=x86
build.bat
```

Clear it afterwards - `set TSLANG_ARCH=` (or `Remove-Item Env:TSLANG_ARCH` in
PowerShell) - since it is a session-wide environment variable, not a
one-shot argument: a later plain `build.bat` or `tslang --install-default-lib`
run in the same shell would otherwise silently build only the x86 tree.

This stages into `__build\defaultlib\{lib,dll}\i386\pc\windows\msvc\<debug|release>\<gc|rc|none>\`,
alongside the x64 tree. It requires two things already built in the compiler
repo:

- the x86 Boehm GC: `prepare_3rdParty.bat <debug|release> x86` in `TypeScriptCompiler`;
- the x86 `TypeScriptAsyncRuntime.lib`, which the DLL build links:
  `scripts\build_tslang_runtime_<debug|release>_x86.bat` in `TypeScriptCompiler`, which
  puts it in `__build\tslang-runtime\<debug|release>\x86\`.

### WebAssembly

With `llvm-ar` on `PATH` (or in `LLVM_AR`):

```
scripts\build_wasm.bat                       # wasm32 and wasm64, release and debug, rc/none/own
scripts\build_wasm.bat wasm32 release rc     # just that one
scripts/build_wasm.sh wasm64 debug own       # the same on a Linux host
```

The output goes to `__build\defaultlib\lib\<wasm32|wasm64>\unknown\unknown\unknown\<debug|release>\<rc|none|own>\libTypeScriptDefaultLib.a`.
It is `lib.ts` with the OS layer `src\lib.wasm.ts`, and no C++ wrappers: these targets have no C
library. tslang links a wasm program with `--allow-undefined`, so the C functions and the wrappers'
functions become imports, which the host that runs the program implements. The compiler repo's
`tslang\test\wasm\host.mjs` is that host, for Node and browsers. There is no `gc` build, because
the collector is not built for wasm.

### Emscripten

With Emscripten's `em++` and `emar` on `PATH` (`emsdk_env`), or `EMSDK` set:

```
scripts\build_emscripten.bat                 # release and debug, rc/none/own
scripts\build_emscripten.bat release rc      # just that one
scripts/build_emscripten.sh debug own        # the same on a Linux host
```

The output goes to `__build\defaultlib\lib\wasm32\pc\emscripten\unknown\<debug|release>\<rc|none|own>\libTypeScriptDefaultLib.a`.
Emscripten has a C and C++ library of its own, so this is the whole library, as on Linux: `lib.ts`,
the OS layer `src\lib.linux.ts` and the C++ wrappers built with `em++ -fwasm-exceptions`. It also
holds the async runtime that other targets link from the compiler's `TypeScriptAsyncRuntime`:
`src\wrappers\async_single_thread.cpp`, whose tasks run on the thread that started them. A program
linked with `em++` or by `tslang --emit=exe -mtriple=wasm32-pc-emscripten` needs nothing else: no
JavaScript host and no C stand-ins. `fetch` has no network.

The library is built with `-pthread`, so it links either way. A program linked with `em++ -pthread`
has threads: `Thread.spawn`, `Worker` and `Atomics.wait` work (see the compiler's `docs/wasm.md` for
the link flags). One linked without `-pthread`, or by `tslang --emit=exe` (a standalone program has
no JavaScript to start threads with), has none: `Thread.spawn` throws there.

### Android

On a Windows host, with the Android NDK (tested with r30) in `ANDROID_NDK_HOME`:

```
scripts\build_android.bat                        # all three ABIs, release and debug, all models
scripts\build_android.bat arm64-v8a release gc   # just that one
```

This builds for API level 29 (the lowest with `timespec_get`) into the same tree as every
other target: `__build\defaultlib\lib\<aarch64|arm|x86_64>\unknown\linux\android\<debug|release>\<gc|rc|none|own>\`.
It needs a `tslang.exe` that can target Android (`TOOL_PATH`, default: the compiler's
release build tree). Android has no libcurl, so HTTP is `src\wrappers\http_stub.cpp`: `fetch()`
throws. Only the static library is built: tslang links it into every Android binary.

The collector and the async runtime come from the compiler repo:
`scripts\build_gc_release_android.bat` and `scripts\build_tslang_runtime_release_android.bat`.
tslang links through the NDK (`--android-ndk-path`, or `ANDROID_NDK_HOME`). For example, for
arm64-v8a under `gc`, a shared library an app loads, or an executable:

```
tslang --emit=dll -mtriple=aarch64-linux-android29 --opt -mm=gc ^
    --default-lib-path=__build ^
    --gc-lib-path=<TypeScriptCompiler>\3rdParty\gc\android\arm64-v8a\release\lib ^
    --tslang-lib-path=<TypeScriptCompiler>\__build\tslang-runtime\release\android\arm64-v8a ^
    mylib.ts -o libmylib.so
```

`--emit=exe` takes the same options. Either way the output is one self-contained binary: the
static default library, collector and libc++ are linked in, so it needs only Bionic's libc, libm
and libdl. The triple has to carry the API level (`...-android29`).

The Windows release zip carries all of this prebuilt for all three ABIs (`arm64-v8a`, `armeabi-v7a`, `x86_64`): the
default library in every mode and model, in its `defaultlib` tree beside the Windows one, and the
collector and async runtime as release builds:

```
defaultlib\...                                 --default-lib-path=<zip>
android\<abi>\lib\libgc.a                       --gc-lib-path=<zip>\android\<abi>\lib
android\<abi>\lib\libTypeScriptAsyncRuntime.a   --tslang-lib-path=<zip>\android\<abi>\lib
```

so with the zip and an NDK, nothing needs building.

## Testing

```
tests.ps1                          # x64, all four passes: release/debug x compile/jit
tests.ps1 -Model own               # under -mm=own (also rc, none; or $Env:TSLANG_MM)
$Env:TSLANG_ARCH="x86"; .\tests.ps1 # x86, release/compile and debug/compile only
./tests.sh rc                      # Linux, under -mm=rc (or TSLANG_MM=rc)
```

The tests of a pass run side by side, one per hardware thread and at most 12; `tests.ps1 -Jobs 4` or
`TSLANG_TEST_JOBS=4` (both scripts) sets another number, and 1 runs them one after another. So a test must not
share a file, a folder or a port with another test. `tests.ps1` needs PowerShell 7 (`pwsh`).

The default memory model is `gc`. A test whose first line starts with `// gc only` is
skipped under any other model, one starting `// not own` under `-mm=own`, one starting `// not rc`
under `-mm=rc`, and one starting `// linux only` by `tests.ps1` (it runs in `tests.sh`), and one
starting `// windows only` by `tests.sh`. A test that should run under every
model but has a part that can't, branches on `__MEMORY_MODEL__` instead.

A test's functions are global symbols, so on Linux one named like a libc function (`read`,
`write`, ...) takes that function's place, for the collector too: a test with its own `read()`
segfaulted under `-mm=gc` as the collector started. Give test functions names libc doesn't use.

The JIT is host-only (`--emit=jit` refuses an x86 target by design), so under
`TSLANG_ARCH=x86` `tests.ps1` prints "jit is host-only; skipped for x86" and runs only
the two compile passes, against the x86 tree built above. It compiles with
`-mtriple=i686-pc-windows-msvc` and points `--gc-lib-path`/`--tslang-lib-path` at the x64
build trees under `TypeScriptCompiler` (the compiler appends `x86` to each itself), so an
x64 value already set in `$Env:GC_LIB_PATH`/`$Env:TSLANG_LIB_PATH` for the session can't
leak into the x86 build.

A test that reads standard input (`console.readLine`) gets it from `tests/<name>.stdin`, which
`tests.ps1` and `tests.sh` pipe into it. `.gitattributes` keeps those files byte for byte, so a
`\r\n` in one stays part of the test. Under `tests.sh` a test without one reads an empty input.

A test whose first line starts with `// websocket server` (or `// windows only, websocket server`) talks to
`scripts/websocket_test_server.py`, which both scripts start. That needs Python; without it the test is skipped.

## Docs

- [fetch / Headers / Response](docs/fetch.md) — built-in HTTP client
- [WebSocket](docs/websocket.md) — built-in WebSocket client
- [process / fs](docs/process-fs.md) — the command line, the environment and the file system

## Implemented classes & functions

Globals (`src/lib.ts`):

- `parseInt`, `parseFloat`, `isNaN`, `isFinite`
- `Boolean`
- `Number`
- `BigInt`
- `Date`
- `RegExp`, `MatchResults`, `MatchIndicesResults`
- `String`: `String.fromCharCode` (each code written as UTF-8, a surrogate pair as one
  character), `String.fromCodePoint` (each code point as UTF-8; outside 0 to 0x10FFFF a `RangeError`), plus the `string` prototype methods it wraps: `at`, `charAt`, `charCodeAt`,
  `codePointAt`, `concat`, `endsWith`, `includes`, `indexOf`, `lastIndexOf`,
  `localeCompare`, `match`, `matchAll`, `normalize`, `padEnd`, `padStart`, `repeat`,
  `replace`, `replaceAll`, `search`, `slice`, `split`, `startsWith`, `substring`,
  `toLocaleLowerCase`, `toLocaleUpperCase`, `toLowerCase`, `toUpperCase`,
  `toWellFormed`, `trim`, `trimStart`, `trimEnd`
- `Math` (static), with `f16round`
- `ArrayBuffer`: resizable only when made with `{ maxByteLength }`; `byteLength`, `resize`, `slice`,
  `transfer(newByteLength?)`, `transferToFixedLength`, `detached`
- `SharedArrayBuffer`: `byteLength`, `growable`, `maxByteLength`, `grow`, `slice`. A growable one
  takes all `maxByteLength` bytes up front, so `grow` never moves them under another thread. A
  typed array cannot view one, so `Atomics` cannot reach its bytes.
- `DataView` over an `ArrayBuffer` or a `SharedArrayBuffer`: `get`/`set` of `Int8`, `Uint8`,
  `Int16`, `Uint16`, `Int32`, `Uint32`, `Float16`, `Float32`, `Float64`, `BigInt64`, `BigUint64`,
  big-endian unless `littleEndian` is `true`. Made without a length over a resizable buffer, it
  follows the buffer's length. A `bigint` is 64 bits and signed here, so `getBigUint64` of 2^63 or
  more comes out negative. Under `-mm=own` the view keeps the buffer it is given (reach it through
  `buffer`).
- `Error`, `RangeError`, `TypeError`, `SyntaxError`, `ReferenceError`, and `SuppressedError`
  (`error`, `suppressed`)
- `Temporal`, the ISO 8601 calendar's part: `Duration`, `Instant`, `PlainDate`, `PlainTime`,
  `PlainDateTime` and `Now` (`instant`, `plainDateTimeISO`, `plainDateISO`, `plainTimeISO`), with
  `from` (ISO 8601 text), `compare`, `add`, `subtract`, `until`, `since`, `equals`, `toString`,
  `toJSON` and `with`. Not here: `ZonedDateTime`, `PlainYearMonth`,
  `PlainMonthDay`, time zones other than UTC and the system's present offset, other calendars, and
  the options bags: `until` and `since` give their default largest unit, and an overflowing day is
  constrained to the month's last. Without a date to count from, a `Duration` with years, months or
  weeks cannot be added, compared or totalled (a `RangeError`), and a day is 24 hours.
  `Instant.epochNanoseconds` is a 64-bit `bigint`, so it holds the years 1677 to 2262. `Now` reads
  the clock to the millisecond.
- `Headers`, `Response`, `fetch` — see [docs/fetch.md](docs/fetch.md)
- `JSON.parse` gives what JavaScript's does, in an `any`: an object is a dictionary of its members, read by name
  (`JSON.parse(text).name`, `.sizes[1]`), an array an `any[]` (not under `-mm=own`, which reads no `any` by key).
  `JsonValue.parse` gives a `JsonValue`, read through accessors: `kind`, `isNull`, `asBoolean`, `asNumber`, `asString`,
  `length`, `at(i)`, `has(key)`, `get(key)`, `keys()`. Asking for the wrong kind is a `TypeError`; a
  key or index that is not there gives a JSON null. Text that is not JSON is a `SyntaxError`, and
  nesting past 512 levels a `RangeError`. A `\u0000` in a string is a `SyntaxError`, because a string
  ends at its first 0. A value is built with `JsonValue.ofBoolean`, `ofNumber`, `ofString`, `newArray`
  and `newObject`, then `push` and `set`; `clone()` makes a deep copy.

  An object's members and an array's elements can also be reached by key: `value["name"]` is
  `value.get("name")`, `value[0]` is `value.get(0)`, and `value["name"] = member` and
  `value[0] = element` call `set`. `get` and `set` take a number for an array and a string for an
  object. Writing past an array's end leaves JSON nulls before the new element, as in JavaScript; a
  negative index is a `RangeError`. A key that names a member of `JsonValue` itself (`length`, `kind`,
  `keys`, ...) is that member, as in TypeScript, so `get` and `set` stay the way to reach a JSON member
  with such a name. Literal string keys need a compiler with TypeScriptCompiler#799 and #800 (for a
  `number | string` key); a key in a variable, or a number, works with any. Under `-mm=own`, writes by
  key crash the compiler for now: use `set` there.

  ```ts
  const config = JsonValue.parse(`{"name":"tslang","sizes":[1,2]}`);
  console.log(config["name"].asString(), config["sizes"][1].asNumber());
  ```
- `console` (static): `log`, `warn`, `error`, `assert`, and `readLine`, which returns the next
  line of standard input without its line break, or `null` at the end of input:

  ```typescript
  let line: string | null = null;
  while ((line = console.readLine()) != null) {
      console.log(`> ${line}`);
  }
  ```

  Text is UTF-8, in a Windows console too, whatever its code page: `console` sets it, and gives it back when the program ends.

  `time`, `timeLog`, `timeEnd`, `count` and `countReset` are Node's, with its texts; a label belongs to the program, so one
  thread may end what another began. `table` (with a list of columns, if you like) and `dir` are made by the compiler:

  ```typescript
  console.time("load");
  const rows = [{ name: "a", size: 1 }, { name: "b", size: 20 }];
  console.timeLog("load", rows.length);    // load: 0.012ms 2
  console.table(rows);
  console.timeEnd("load");                 // load: 0.214ms
  console.count("a");                      // a: 1
  ```

  For the terminal: `isTerminal(stream?)`, `columns()`, `styleText("red", text)`, `clear()` and `readHidden(prompt)`. A pipe or
  a file gets no colours and nothing of `clear`:

  ```typescript
  console.log(console.styleText("green", "ok") + " 12 files");
  console.error(console.styleText("red", "error", "stderr") + ": no such file");
  const password = console.readHidden("Password: ");    // null at the end of the input
  ```

  The styles are `bold`, `dim`, `italic`, `underline`, `inverse`, `red`, `green`, `yellow`, `blue`, `magenta`, `cyan`, `white` and
  `gray`; for two of them put one inside of the other. `NO_COLOR` turns them off, `FORCE_COLOR` on. Pad a text first and style it
  then: `padEnd` counts what a style adds.

Generics (`src/generics/lib.generics.ts`):

- `Array<T>`, `TypedArray<T>` (and the typed-array aliases: `Int8Array`, `Uint8Array`,
  `Int16Array`, `Uint16Array`, `Int32Array`, `Uint32Array`, `BigInt64Array`,
  `BigUint64Array`, `Float32Array`, `Float64Array`). A typed array is made from an array of
  its elements (`new Uint8Array([1, 2, 3])`) or a length (`new Uint8Array(4096)`, each element 0)
- `Uint8ClampedArray`, which clamps a number written to it into 0..255 and rounds half to even, and
  `Float16Array`, of IEEE 754 binary16 elements. Both have `TypedArray`'s methods, with a `number`
  element.
- `T[]` and `Array<T>` also have `flatMap`, `toSpliced` (`splice` on a copy), and `T[][]` has
  `flat()`, which takes away one level only: a depth would make the result's type depend on a number
- `Map<K, V>`, and `Map.groupBy(items, keySelector)`, a `Map` of each key to its items, the keys in
  the order they first come (not under `-mm=own`, whose Map values cannot be arrays)
- `Set<V>`
- `Atomics`: `add`, `sub`, `and`, `or`, `xor`, `exchange`, `compareExchange`, `load`,
  `store`, `isLockFree` over the integer typed arrays, and `wait`/`notify` over an
  `Int32Array` or a `BigInt64Array` (no `waitAsync`)
- `ObjectDictionary<T>`, the value of a string index signature (`{ [key: string]: T }`) and of an
  object literal with a key known only at run time: the one object that gains and loses keys. The
  compiler's `Object` functions take it: `Object.keys`, `getOwnPropertyNames`, `values` and
  `entries` give its entries in the order they were added, `Object.hasOwn(d, k)` is `k in d`,
  `Object.assign(d, ...sources)` copies each source's fields or entries into it, and
  `Object.fromEntries(pairs)` makes one of an array of `[key, value]` pairs.
  `Object.preventExtensions`, `seal` and `freeze` close it, and `Object.isExtensible`, `isSealed`
  and `isFrozen` say how far; a write it no longer takes then throws a `TypeError`, as in
  JavaScript's strict mode. Any other object's keys are fixed when it is made, as a sealed object's
  are: `Object.isSealed` of it is `true`, `isExtensible` `false`, and `Object.freeze` of it is the
  object itself (not frozen). An array grows, so it is extensible; a number or a string is frozen.
- `Reflect`: `get`, `set`, `has`, `ownKeys`, `deleteProperty`, `isExtensible`,
  `preventExtensions`, `apply`, `construct`. A target's keys are looked up at run time, as those of
  a value of type `any`: a class's public fields, accessors and methods (of its actual class), an
  object literal's or a tuple's fields, an array's indices, a dictionary's entries; `get` gives an
  `any`. `ownKeys` gives what `Object.keys` does (no accessors, methods or `"length"`). A
  dictionary gains a key by `set` and loses one by `deleteProperty`, until `preventExtensions` (or
  `Object.seal`, `Object.freeze`) closes it. Any other object is sealed: `set` of a key it does not
  have, or of a value its type does not take, is `false`, as is `set` of an object literal (boxed
  as `any`, it is a copy), and `deleteProperty` of a key it has; `isExtensible` is `false`. An array
  is extensible but can't be closed: `preventExtensions` of one is `false`. `apply` does not use
  `thisArgument`. What can't be done throws a `TypeError` saying the method is not available: as
  there are no prototypes or property descriptors, `getPrototypeOf`, `setPrototypeOf`,
  `defineProperty`, `getOwnPropertyDescriptor`. The key operations (`deleteProperty` too) need the
  compiler's run-time keys of `any`, so they are not under `-mm=own`; there `construct` is lent its
  arguments array, so a constructor can't keep a string or an object from it.
- `Thread`: `Thread.spawn(fn)` runs `fn` on a new native thread and returns a `ThreadHandle<R>`
  whose `join()` waits for it and gives back `fn`'s result, or throws an `Error` with the message
  of what `fn` threw. `Thread.hardwareConcurrency()` says how many threads the machine runs at
  once. Threads share memory through what their functions capture, such as an `Int32Array` used
  with `Atomics`. Join every thread. Under `-mm=rc` what the function captures is marked shared
  (`Shared.share`), so its counts change atomically. Under `-mm=gc` the thread registers with the
  collector. Under `-mm=own` captured values move into the thread, so threads that share an array
  hold it in a `const` `Shared<T>` each function captures, which works under every model. A thread
  can return an object; `join()` lends it, and the `ThreadHandle` keeps it.

  ```ts
  const counter = new Shared(new Int32Array([0]));
  const workers: ThreadHandle<int>[] = [];
  for (let t = 0; t < 4; t++) {
      workers.push(Thread.spawn((): int => {
          for (let i = 0; i < 1000; i++) Atomics.add(counter.value, 0, 1);
          return 1000;
      }));
  }
  for (const w of workers) w.join();
  console.log(Atomics.load(counter.value, 0)); // 4000
  ```
- `Worker<In, Out>`, as MDN's `Worker`: a function on its own thread that talks to the thread that
  made it only through messages. `new Worker(body, name?)` runs `body(self)` on a new thread, where
  `self` is a `WorkerScope<In, Out>` (MDN's `DedicatedWorkerGlobalScope`: `postMessage`, `onmessage`,
  `close()`, `name`); `body` sets `self.onmessage` and returns, and the worker then hands each
  message to it until it calls `self.close()`. The worker is a function, not a script URL, and `self`
  is its parameter, not a global. On the creating side, `postMessage`, `onmessage` and `onerror`
  are as in a browser, with `MessageEvent<T>` (`data`) and `ErrorEvent` (`message`).
  There is no event loop to deliver what the worker posts, so the creating thread asks for it:
  `receive(timeout?)` takes the next message; `dispatch(timeout?)` hands what has arrived to
  `onmessage` / `onerror` and says how many, from the program's own loop; `join()` does so until the
  worker has closed, then ends its thread. `terminate()` ends a worker that never closes: what is
  queued for it is dropped, it stops once the handler running now returns (it is not interrupted),
  and nothing more is delivered from it. Join or terminate every worker. `closed` says whether it
  has ended.
  What the worker throws reaches `onerror` (none set: it is written to stderr); a throw from a
  handler leaves the worker running, a throw from `body` ends it. A message is handed over, not
  copied: under `-mm=own` it moves, and elsewhere the sender should not change it afterwards (post
  `JSON.stringify(x)` for a copy).
  Under `-mm=own` a handler kept in an object can't change a local of the function that set it, so
  a creating-side `onmessage` keeps its state in a `Shared<T>` it captures, or the program uses
  `receive()`. And once `body` captures anything from the creating thread, the worker's handlers can
  use that (through a second handle, `const counter = shared;` inside `body`) or post with `self`,
  not both.

  ```ts
  const worker = new Worker<int, string>((self: WorkerScope<int, string>) => {
      self.onmessage = (e: MessageEvent<int>) => {
          self.postMessage(`squared: ${e.data * e.data}`);
      };
  });
  worker.onerror = (e: ErrorEvent) => console.error(e.message);
  for (let i = 1; i <= 3; i++) worker.postMessage(i);
  for (let i = 1; i <= 3; i++) {
      const reply = worker.receive();
      if (reply != undefined) console.log(reply.data); // squared: 1, squared: 4, squared: 9
  }
  worker.terminate();
  ```
- `JSON.stringify(value, null, space)` takes numbers, strings, booleans, `null`, arrays of those,
  `JsonValue`s, and classes with a `toJSON()`, which can return a `JsonValue` to write out the class's
  fields. An object literal or a tuple is a `TypeError`, a `BigInt` too. `space` is a number or a
  string; a replacer is not supported, only `null`.
  It takes all of these under every memory model; under `-mm=own` it writes out a copy of a `JsonValue`
  it is given (`clone()`), since the value is only lent to it. `set` and `push` return `this`, so a
  chain from a new value (`JsonValue.newObject().set("a", ...)`) can be returned or kept under every
  model.
- `WeakMap<K, V>`: `get`, `set`, `has`, `delete`. `WeakSet<K>`: `add`, `has`, `delete`. Keys are
  objects, compared by identity. `-mm=gc` only, as `WeakRef` is. A value is held strongly, so a value
  that refers to its own key keeps that key alive.
- `FinalizationRegistry<H, T>`: `register(target, heldValue, unregisterToken?)`, `unregister`, and
  `cleanupSome(callback?)` from the TC39 proposal. `H` is the held value's type, `T` the targets'
  class (an unregister token is a `T` too). Built on `WeakRef`, so under `-mm=gc`, `own` and `none`,
  not `rc`. There is no event loop, so the callback runs at the registry's next use (`register`,
  `unregister`, `cleanupSome`), for each target freed by then: under `gc` once the collector has run,
  under `own` once its owner has given it up, under `none` never.
- `DisposableStack`: `use`, `adopt`, `defer`, `move`, `dispose`, `disposed`; disposed by `using`
  too. Resources go last added first, and one that throws does not stop the rest; two failures make
  a `SuppressedError`. Under `-mm=own`, `use` of an object is refused (it keeps the object and gives
  it back); `defer` and `adopt` of a copied value work.
- `Promise`: `resolve`, `reject`, `all`, `allSettled`, `race`, `any`. The compiler takes
  `Promise<T>` as `T` (an async function returns its value and `await` gives it back), so
  these work on values that have already settled and a rejection is a thrown exception.
  There is no `then`/`catch`/`finally`.
- `Stdio`: bytes to and from the standard streams, as they are. `Stdio.read(buffer)` fills a
  `Uint8Array` from stdin and says how many bytes it read (fewer than `buffer.length` only at
  the end of input, 0 when nothing was left); `Stdio.readAll()` gives the rest of stdin;
  `Stdio.write(bytes)` / `Stdio.writeError(bytes)` write to stdout / stderr and flush. On
  Windows each call switches its stream to binary mode and back, so `"\n"` stays one byte and a
  0x1A byte doesn't end the input, while `console.log`/`console.readLine` keep text mode. Reads
  share stdin's buffer with `console.readLine`, so the two can be mixed.
- `TextEncoder`, `TextDecoder` (UTF-8 only). `encode` copies a string's bytes (strings are UTF-8
  already); `encodeInto` writes whole characters that fit and reports `read` in UTF-16 units.
  `decode` turns each ill-formed sequence into U+FFFD, or throws a `TypeError` with
  `{ fatal: true }`, and drops a leading BOM unless `{ ignoreBOM: true }`. Another encoding label
  is a `RangeError`, and there is no `stream` option. A string ends at its first 0, so a 0 byte
  ends the decoded string there.

  ```ts
  const text = new TextDecoder().decode(Stdio.readAll());
  Stdio.write(new TextEncoder().encode(text.toUpperCase()));
  ```
- `WebSocket`: a client that blocks, `WebSocket.connect(url)`, `send`, `sendBytes`, `receive`, `close`, and
  `for (const message of ws)`. Windows and Linux; no events. See [docs/websocket.md](docs/websocket.md).
- `process`, as Node's, with functions where Node has properties: `argv()`, `getEnv(name)` (or
  `undefined`), `setEnv`, `unsetEnv`, `env()` (`[name, value]` pairs), `cwd()`, `chdir`, `pid()`, `platform()`,
  `exit(code)`. See [docs/process-fs.md](docs/process-fs.md).
- `process.parseArgs({ port: 8080, verbose: false }, { p: "port" })`: the command line's options, each with the type of its
  default. See [docs/process-fs.md](docs/process-fs.md).
- `os`, as Node's: `homedir()`, `tmpdir()`, `hostname()`, `availableParallelism()` and `EOL()`. `fs.mkdtempSync(prefix)` makes a
  temporary directory, and `using temp = fs.mkdtempDisposableSync(prefix)` removes it again. See
  [docs/process-fs.md](docs/process-fs.md).
- `fs.openSync(path, flags)`: a file that stays open, an `fs.File` with `read`, `readLine`, `write`, `position` and more, for
  `using`. See [docs/process-fs.md](docs/process-fs.md).
- `process.untilStopped(() => { ... })`: Ctrl+C ends what the function waits for, by an error, so that `using` and `finally`
  clean up. See [docs/process-fs.md](docs/process-fs.md).
- `fs.watch(directory, { recursive, ignore })`: `changes(timeout)` waits until something in it changes and gives the paths, each
  once for a save. See [docs/process-fs.md](docs/process-fs.md).
- `fs`, synchronous, by Node's names: `existsSync`, `statSync`, `readFileSync` (a `Uint8Array`),
  `readTextFileSync` (a string), `writeFileSync`, `writeTextFileSync`, `appendFileSync`,
  `appendTextFileSync`, `readdirSync` (sorted), `mkdirSync` (`{ recursive }`), `rmSync`
  (`{ recursive, force }`), `rmdirSync`, `renameSync`, `copyFileSync`. An error is an `Error` with
  Node's message, `"ENOENT: no such file or directory, open 'a.txt'"`. See
  [docs/process-fs.md](docs/process-fs.md).

  ```ts
  const args = process.argv();
  const name = args[args.length - 1];
  if (!fs.existsSync(name)) {
      console.error(`${name}: not found`);
      process.exit(1);
  }
  fs.writeTextFileSync(name + ".upper", fs.readTextFileSync(name).toUpperCase());
  ```
- `child_process.spawnSync(command, args, { cwd, env, input, timeout, stdio }, bytes)`, as Node's: runs a program without a
  shell and waits for it. The result has `status`, `signal`, `timedOut`, `stdout()`, `stderr()`, `stdoutBytes()` and
  `stderrBytes()`; a program that does not start is an `Error`. See [docs/process-fs.md](docs/process-fs.md).
- `child_process.spawn(command, args, { cwd, env, timeout, stdio, stderr })`: starts a program to talk to while it runs, with
  `writeText`, `readLine(timeout)`, `read`, `closeStdin`, `wait(timeout)` and `kill`. Each call waits, where Node has events, and
  `using` ends the program. See [docs/process-fs.md](docs/process-fs.md).

- `path`, as Node's and with its results: `join`, `resolve`, `normalize`, `relative`, `isAbsolute`, `dirname`, `basename`,
  `extname`, `parse`, `format`, and as functions `sep()` and `delimiter()`. `path.posix` and `path.win32` have one system's
  rules everywhere. See [docs/process-fs.md](docs/process-fs.md).
- `crypto`: `randomBytes(n)`, `randomUUID()`, `createHash("sha256")` and `createHmac("sha256", key)` with `update`, `digest`
  and `digestHex`, and `timingSafeEqual(a, b)`. SHA-256 only. See [docs/crypto.md](docs/crypto.md)
- `http.Server`: `new http.Server((request) => new Response(200, new Headers(), "hello"), { port: 8080 }).run()`. HTTP/1.1,
  on this computer only unless told otherwise, with one thread or several. See [docs/http-server.md](docs/http-server.md)

Errors (`src/core/core.d.ts`):

- `Error`
- `RangeError`
- `SyntaxError`

Not yet implemented, both needing changes in the compiler rather than here: a `Promise` object
(`then`/`catch`/`finally`), since the compiler takes `Promise<T>` as `T`; and `Symbol` beyond the
well-known symbols used internally, since `Symbol` is built into the compiler and a library
declaration of it hides `[Symbol.iterator]`.
