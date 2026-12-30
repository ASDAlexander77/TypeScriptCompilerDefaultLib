# fetch / Headers / Response

A minimal, synchronous HTTP client built into the default library, modeled after the
web-standard `fetch()` API.

## API

```ts
function fetch(url: string, init?: {
    method?: string,
    headers?: [string, string][],
    body?: string,
    timeout?: number          // milliseconds, for the whole request
}, bytes?: Uint8Array): Response;   // bytes: a body that is not text

class Headers {
    constructor(init?: [string, string][]);
    static parse(rawHeaders: string): Headers;

    append(name: string, value: string): void;
    set(name: string, value: string): void;
    get(name: string): string | null;
    has(name: string): boolean;
    delete(name: string): void;
    toRawString(): string;
}

class Response {
    constructor(status: int, headers: Headers, body: string | Uint8Array);

    status: int;
    headers: Headers;

    get ok(): boolean;      // true for 2xx status codes
    text(): string;
    bytes(): Uint8Array;     // a copy of the whole body
    json(): JsonValue;       // the body as JSON; a SyntaxError if it is not
}
```

## Example

```ts
const response = fetch("http://example.com/");
if (response.ok) {
    console.log(response.text());
}

const posted = fetch("http://example.com/api", {
    method: "POST",
    headers: [["Content-Type", "application/json"]],
    body: '{"hello":"world"}'
});

// bytes, both ways, and 5 seconds at most
const image = fetch("http://example.com/image", { method: "PUT", timeout: 5000 }, fs.readFileSync("a.png"));
fs.writeFileSync("b.png", image.bytes());
```

## Several at once

`fetch` blocks the thread it is called on, and no other. `Thread.spawn` gives each request a thread of its own, and
`join` waits for its `Response`:

```ts
const a = Thread.spawn(() => fetch("http://example.com/a", { timeout: 5000 }));
const b = Thread.spawn(() => fetch("http://example.com/b", { timeout: 5000 }));
console.log(a.join().status, b.join().status);
```

What a `fetch` throws, `join` throws, as an `Error` with the same message. Join every thread that is started. Each is a
thread of the system's, so this is for a handful of requests, not for thousands. `tests/fetch_threads.ts` does this.

## Behaviour

- `text()` ends at the body's first 0, as every string here does. `bytes()` has all of it.
- `timeout` is for all of it: connecting, redirects, the last byte of the body. Running out of it is an `Error`
  (`fetch timed out`), and less than 1 a `RangeError`. Without one the platform's own limits hold.
- A body that ends before its `Content-Length`, or before the last chunk, is an `Error`: the connection was lost.
- A body of 2 GB or more is an `Error`.
- On Linux a `timeout` does not end a name lookup that hangs when libcurl is older than 7.87.
- A line break in the method or in a header is a `TypeError`, and nothing is sent.
- `bytes` is an argument of its own and not `init`'s `body`: `string | Uint8Array` in the type of an object does not
  work in the library with today's compiler (TypeScriptCompiler#2812). Giving both is a `TypeError`.

## Design notes

- **Synchronous, not `async`.** An `async function` that gives a class compiles, which it once did not, but
  calls of `async` functions do not overlap: each runs to its end before the next begins, with `Promise.all` too. Three
  that sleep for 500 ms take 1.5 s (v0.0-pre-alpha173). An `async` `fetch` would block just the same; threads do not, see
  above.
- **`Headers` stores entries as two parallel arrays** (`names`/`values`), not a `Map`.
  A `Map<string, string>` field triggered an unrelated linker issue (duplicate
  `Headers..size` COMDAT symbols) when a program using `Headers` was compiled and
  linked against the static default lib. Parallel arrays sidestep it; header lists
  are always small, so the O(n) lookup cost is negligible.
- **No cookies are kept.** A cookie a response sets is not sent by a later `fetch`, nor to the page a redirect
  leads to. The program's own `Cookie` header is sent.
- **Each `fetch` makes its own connection**, so many small requests to one server pay for that each time, over
  `https` most. One kept from an earlier request may be closed by the server just as it is used, and a `POST`
  that fails so can't be sent again safely.
- **`json()` returns a `JsonValue`**, read through its accessors, as `JsonValue.parse` gives one; `JSON.parse(await
  r.text())` gives an `any` read by name. See `JSON.parse` in the README.

## Platform implementation

Native networking lives in `src/wrappers/`:

- **Windows** (`http.cpp`): uses WinHTTP, with one session for the process: a session for each request left
  a handle behind each time. It works asynchronously below a call that blocks, as `websocket.cpp` does: WinHTTP's
  own timeouts are for each step, and a server that sends a byte now and then never runs out of them. WinHTTP
  takes a connection that is lost for the end of the body, so the length is compared here. Strings are converted UTF-8 ↔ UTF-16 at the
  WinHTTP boundary only; everywhere else in the runtime, strings are narrow/UTF-8
  (see `lib.win32.ts`'s CRT bindings for the established convention).
- **Linux** (`http_linux.cpp`): uses libcurl, loaded with `dlopen` (`libcurl.so.4`) on the first
  request, not linked (TypeScriptCompiler#1212): a program that never fetches doesn't depend on
  libcurl. Building the library needs curl's headers (`libcurl4-openssl-dev`).
- **Android** (`http_stub.cpp`): libcurl is not part of the platform, so every request
  fails and `fetch()` throws.

A request that runs out of time has the error code -2 on every platform. Any other that fails throws `fetch failed
with error <code>`, the code being the
platform's own: a WinHTTP error (`GetLastError()`) on Windows, a `CURLcode` on Linux (-1 when
curl could not start, 2 (`CURLE_FAILED_INIT`) when libcurl can't be loaded), -1 on Android.

All three expose the same `extern "C"` surface (declared in `src/native/lib.native.d.ts`):
`http_request`, `http_response_success`, `http_response_error_code`,
`http_response_status`, `http_response_headers_length` /
`http_response_headers_copy_to`, `http_response_body_length` /
`http_response_body_copy_to`, `http_response_free`. `fetch()` in `src/generics/lib.generics.ts` wraps
these into the `Headers`/`Response` classes; it is there, and not in `src/lib.ts`, for `Uint8Array`, as `WebSocket` is.

`tests/fetch_bytes.ts` and `tests/fetch_timeout.ts` talk to `scripts/websocket_test_server.py`, as `websocket.ts` does.

## Known compiler bug this feature exposed (now fixed)

Building the default lib in release mode initially crashed `Headers.parse()` with a
segfault on realistic multi-header input, while the identical code worked in debug
builds. Root cause: MLIR's generic CSE pass ran on the `ts` dialect before allocation
calls were lowered, and `ts.Cast` (the op that materializes a fresh heap allocation
when casting an empty-array literal to a heap-backed array type) was incorrectly
marked `Pure`. Two structurally-identical casts — one per class field initialized to
`[]` in a constructor — got merged into one, aliasing the two fields' backing arrays.
Fixed upstream in `TypeScriptCompiler` (commit `795fbe0e`, "Fix root cause of
GC_malloc CSE bug: CastOp was incorrectly marked Pure"), with a regression test at
`tslang/test/tester/tests/gc_malloc_cse_o3.ts`.
