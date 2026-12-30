# fetch: bytes, a timeout, checked headers

**Status:** approved 2026-12-30.

## Why

`fetch` lost data without a word. Measured on Windows with a local server:

| Case | Before |
|---|---|
| a body of 5 bytes with a 0 in it | `text()` gives 2 of them, and nothing gives the rest |
| the server says 1000 bytes, sends 9 and is gone | `ok` is `true`, with the 9 bytes |
| a header value with a line break in it | the server gets a second header |

And a program could not say how long it waits. `WebSocket` has bytes, a timeout and checked headers already.

## Goals

```ts
fetch(url, { method?, headers?, body?: string | Uint8Array, timeout?: number }): Response
Response.bytes(): Uint8Array   // new; text() and json() stay
```

- `bytes()` gives a copy of the whole body. `text()` still ends at the first 0, as every string here does.
- `timeout` is milliseconds for the whole request: connecting, redirects, the last byte of the body. Running out of
  it is `Error("fetch timed out")`; less than 1, or NaN, is a `RangeError`, as in `WebSocket.connect`.
- A line break in a header's name or value, or in the method, is a `TypeError`, and nothing is sent.
- A body that is cut off is `fetch failed with error <code>`, not a success.
- Programs that use `fetch` and `Response` today still compile, `new Response(status, headers, text)` too.

## Not goals

Streaming, cancelling, keeping connections, `FormData`, a limit on the body's size. On Android and WebAssembly
`fetch` goes on failing.

## Approaches

**Where the classes live.** `fetch` and `Response` move from `lib.ts` to `lib.generics.ts`, generic by a default, as
`WebSocket` is. In `lib.ts` a class that names `Uint8Array` would be built into the library and into each program,
and a debug link finds it twice. (Picked.)

**The timeout on Windows.**
- WinHTTP asynchronously, one deadline for all the waits, as `websocket.cpp`. (Picked.)
- `WinHttpSetTimeouts` alone: a limit for each step, so a server that sends a byte now and then is never late.
- Closing the request from a watching thread: races with the calls that use the handle.

On Linux `CURLOPT_TIMEOUT_MS` is this deadline.

**The native interface.** `http_request` takes the timeout as one more argument. A new function would need the
compiler's wasm host (`tslang/test/wasm/host.mjs`) to have it; an argument more does not. A timeout is error -2 on
every platform.

## Changed while building

The bytes of a request are a third argument, `fetch(url, init, bytes)`, not `init.body`. The compiler takes a
`Uint8Array` inside an object's type, in the library, before that class is made (TypeScriptCompiler#2812). What was tried instead:

- the union in an interface in `lib.d.ts`: works, but every program that compiles then makes the class, and "hello world"
  took about 3.3 s instead of 1.8 s;
- `body?: any`: under `own` a `fetch` with `headers` no longer compiles;
- the body's type as a type parameter: does not compile.

On Windows a body cut off is found by its length: WinHTTP does not tell.

## Left to the builder

WinHTTP's own limits must not end a request before a longer `timeout` does. A request that ran out of time may still
be using its buffers, so they belong to native code, not to the program.
