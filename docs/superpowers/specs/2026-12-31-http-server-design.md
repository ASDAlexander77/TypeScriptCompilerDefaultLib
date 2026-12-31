# http.Server

**Status:** approved 2026-12-31.

## Why

The library has HTTP and WebSocket clients and no server: a program cannot offer a local page, a hook for another service or
an API.

## What

```ts
const server = new http.Server((request) => new Response(200, new Headers(), "hello"), { port: 8080 });
server.run();      // blocks until server.close()
```

- `http.Request`: `method`, `url`, `headers`, `text()`, `bytes()`, `json()`. The answer is the `Response` of `fetch`.
- `http.ServerOptions`: `port` (0, or none: a free one), `host` ("127.0.0.1"), `threads` (1), `timeout` for a request to
  arrive (30000 ms), `maxBody` (16 MB).
- `server.port`, `server.run()`, and `server.close()`, from a handler or another thread.
- A handler that throws: 500 to the client, the message to `server.onerror`, which prints it to stderr until it is set, as
  `Worker` has it. A request that is malformed or too large: 4xx, and the
  handler does not see it.

Not there: HTTPS, HTTP/2, keep-alive, routing, streaming, WebSocket connections, static files.

## How

- One C++ file on the systems' sockets, `src/wrappers/http_server.cpp`. No library but ws2_32 on Windows.
- One of the threads in `run` waits for all connections at once and takes in what they send. A handler gets a request once it
  is whole, so that a slow client, or a browser's spare connection, does not hold a thread.
- A connection is for one request.
- One thread is the default, as handlers then need no `Atomics`.
- The classes are in the namespace, so a program can have a `Server` and a `Request` of its own.

## Size

It has to stay small: a program without it does not grow at all, and one with it at most 30 KB over one with `fetch`
(measured: 29.5 KB on Windows under gc, 38.5 KB under own).

## Approaches

1. **Sockets and HTTP/1.1 written here** (picked).
2. http.sys and libmicrohttpd: other behaviour on each system, and a library to install on Linux.
3. Sockets for TypeScript, and HTTP in it: a larger interface to keep, and larger programs.

`http.createServer(handler)`, as in Node, is not possible with today's compiler when the handler is an arrow in the call
(TypeScriptCompiler#2870); a constructor is not affected.

## Tests

`tests/http_server.ts` with `fetch` as the client, and `tests/http_server_raw.ts` with `scripts/http_server_client.py`, which
sends what `fetch` would not: requests in pieces, malformed ones, too large ones, many at once.
