# fetch: bytes, timeout, checked headers - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** `fetch` sends and gives bytes, keeps to a timeout, refuses headers with line breaks and never calls a cut-off body a success.

**Architecture:** `fetch` and `Response` move to `lib.generics.ts` next to `WebSocket`. `http_request` gets a timeout; on Windows it is rewritten on asynchronous WinHTTP with one deadline, on Linux it sets curl's.

**Tech Stack:** tslang TypeScript, C++17, WinHTTP, libcurl, Python (the test server).

**Spec:** `docs/superpowers/specs/2026-12-30-fetch-bytes-timeout-design.md`

## Global Constraints

- No new native symbol: the compiler's wasm host has only today's.
- `http_response_error_code` is -2 for a timeout, on every platform.
- Cookies and keep-alive stay off on Windows; `tests/fetch_session.ts` and `tests/fetch_handles.ts` stay green.
- gc, rc, none and own; the released compiler and the sibling build.
- Test against this worktree's `__build`: set `TOOL_PATH`, or `tests.ps1` takes the main checkout's.

## Review Focus

- A download of many bytes with zeros in it comes back whole (Task 1, `/http/bytes`).
- An empty `Uint8Array`, and a `subarray`, as the body (Task 1).
- A server that trickles: each gap is short, the sum is over the timeout (Task 1, `/http/trickle`).
- `HEAD`: a `Content-Length` and no body is not a cut-off body (Task 1).
- Requests that time out one after another leave no handles (Task 3).

### Task 1: the tests

**Files:** `scripts/websocket_test_server.py` (`http`), create `tests/fetch_bytes.ts`, `tests/fetch_timeout.ts`

- [x] Server paths, in bytes throughout: `bytes`, `echo-body`, `x-headers`, `cut`, `cut-chunked`, `to-end`, `idle?s`, `trickle`, `slow-redirect`
- [x] The two tests; both fail against today's library

### Task 2: the library

**Files:** `src/generics/lib.generics.ts`, `src/lib.ts`, `src/lib.d.ts`, `src/native/lib.native.d.ts`

**Interfaces:** `http_request(method: string, url: string, headers: string, body: Opaque, bodyLength: index, timeout: int): Opaque`; `class Response<T = u8>`; `function fetch<T = u8>(url: string, init?: { ... }, bytes?: Uint8Array): Response` (planned as `init.body`: see the spec)

- [x] Move, `bytes()`, the checks; `scripts/check_declarations.ps1` passes

### Task 3: the wrappers

**Files:** `src/wrappers/http.cpp`, `http_linux.cpp`, `http_stub.cpp`; `tests/fetch_handles.ts`

- [x] Linux: `CURLOPT_TIMEOUT_MS`, `CURLOPT_CONNECTTIMEOUT_MS`; `HEAD` waits for no body
- [x] Windows: an asynchronous session of its own, request state counted and freed on `HANDLE_CLOSING`, the deadline in every wait
- [x] Handles of requests that timed out are counted in `fetch_handles.ts`

### Task 4: verification and docs

- [x] Windows release: the fetch, header and WebSocket tests, compiled and JIT, four models; then the whole suite
- [x] No duplicate symbols: `--emit=llvm --di --opt_level=0` of an empty program defines no `Response`
- [x] Linux: the same tests in WSL when a compiler is there, else say so
- [x] `docs/fetch.md`
