# http.Server

A small HTTP/1.1 server. `http` is a global namespace; nothing is imported.

```ts
const server = new http.Server((request) => {
    if (request.url == "/hello") {
        return new Response(200, new Headers([["Content-Type", "text/plain"]]), "hello");
    }

    return new Response(404, new Headers(), "not found");
}, { port: 8080 });

console.log(`http://127.0.0.1:${server.port}/hello`);
server.run();      // until server.close()
```

It listens from the constructor on, and answers in `run`, which blocks. The answer is the `Response` that `fetch` gives, so a
handler can hand on what it fetched.

## The request

- `method`, and `url` as it was sent: `/a%20b?c=d`, with nothing decoded.
- `headers`, a `Headers`. One that was sent twice is joined with `, `.
- `text()`, `bytes()` and `json()`, as `Response` has them.

## Options

| | without it | |
|---|---|---|
| `port` | a free one | `server.port` tells which |
| `host` | `"127.0.0.1"` | this computer only; `"0.0.0.0"` is for others too |
| `threads` | 1 | how many handlers run at the same time |
| `timeout` | 30000 | milliseconds for a request to arrive, and for a client to take a part of the answer |
| `maxBody` | 16 MB | bytes |

An option that is out of range is a `RangeError`, and an address that cannot be used an `Error`: `Cannot listen on
127.0.0.1:8080: the port is in use`.

## Threads

With one thread, handlers run one after the other, on the thread `run` was called on, and may change any variable. A slow
client does not hold up the others, but a slow handler does.

With more, the handler runs on several at once. What they share they change through `Atomics`, or each has its own: see
`Thread` in the README.

`run` can have a thread of its own, and `close` ends it from another one, or from a handler:

```ts
const running = Thread.spawn((): int => { server.run(); return 0; });
// ...
server.close();
running.join();
```

A request that a handler has when `close` is called is still answered. The others are dropped.

`process.untilStopped(() => { server.run(); })` ends `run` the same way on Ctrl+C: see [process-fs.md](process-fs.md).

## Errors

- A handler that throws gives the client a 500 with nothing in it. The message goes to `server.onerror`, which prints it to
  stderr until it is set: `server.onerror = (e: ErrorEvent) => { ... }`. With several threads it is called on any of them. A
  status below 200 or above 599, and a line break in a header, count as thrown.
- A request that is malformed gets a 400, one that takes too long a 408, a body over `maxBody` a 413, a head over 64 KB a 431.
  The handler does not see them.
- `Content-Length`, `Transfer-Encoding`, `Connection` and `Date` are the server's own; the handler's are left out.

## Limits

- **No HTTPS.** For the public, put a proxy that has it in front, such as nginx or Caddy. It is also a better match for clients
  that mean harm: this server holds 128 connections at a time, and the next wait.
- One request for each connection, no HTTP/2, no streaming: a request and its answer are in memory as a whole.
- One `Set-Cookie` in an answer, as `Headers` joins two into one.
- No routes, no files, no WebSocket connections.
- A program with a server is about 30 KB larger than one with `fetch` (40 KB under `-mm=own`). One without does not grow.

`src/wrappers/http_server.cpp` has the sockets and HTTP. One of the threads in `run` waits for all connections at once and
takes in what they send; a handler gets a request once it is whole.
