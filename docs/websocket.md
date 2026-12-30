# WebSocket

A WebSocket client that blocks, as [`fetch`](fetch.md) does. It is not JavaScript's `WebSocket`: there
are no events. The connection is made by the static `WebSocket.connect`, which leaves
`new WebSocket(url)` free for a client with events.

## API

```ts
class WebSocket {
    static connect(url: string, init?: {
        protocols?: string[],
        headers?: [string, string][],
        timeout?: number,         // milliseconds, for all of connect
        maxMessageSize?: number   // bytes
    }): WebSocket;

    readonly isOpen: boolean;
    protocol: string;       // the subprotocol the server picked, "" for none
    closeCode: int;         // once the connection has ended
    closeReason: string;

    send(text: string): void;
    sendBytes(bytes: Uint8Array): void;
    receive(timeout?: number): WebSocketMessage | null;
    [Symbol.iterator](): the messages, until the connection is closed
    close(code?: int, reason?: string): void;
}

class WebSocketMessage {
    isBinary: boolean;
    text(): string;
    bytes(): Uint8Array;
}
```

## Example

```ts
using ws = WebSocket.connect("wss://example.com/feed", {
    headers: [["Authorization", "Bearer ..."]]
});

ws.send("subscribe");
for (const message of ws) {
    console.log(message.text());
}

console.log("closed:", ws.closeCode, ws.closeReason);
```

With something else to do between the messages:

```ts
while (ws.isOpen) {
    const message = ws.receive(100);
    if (message != null) {
        console.log(message.text());
    }

    // ...
}
```

## Behaviour

- `connect` returns once the server has agreed. It throws an `Error` when there is no connection
  (`WebSocket connect failed with error <code>`, the platform's own code as in `fetch`) or the server
  answers with something else (`the server answered 403`), and a `SyntaxError` when the URL is not `ws://`
  or `wss://`. Redirects are not followed.
  `timeout` is for the whole of it, and running out of it is an `Error` (`WebSocket connect timed out`).
  Without one the platform's own limits hold. On Linux it does not end a name lookup that hangs when libcurl is older
  than 7.87.
- `receive` waits for the next whole message, for as long as it takes. It gives `null` once either side has
  closed the connection. A connection that was lost instead is an `Error`.
- `receive(timeout)` waits that many milliseconds at most, and `receive(0)` only takes what is there. When
  the time is up it gives `null` too, and `isOpen` is still `true`. What has come of a message by then is
  kept, and a later `receive` gives the whole of it.
- `for (const message of ws)` is `receive()` until the connection is closed. Leaving the loop leaves the
  connection open.
- `maxMessageSize` is the longest message the program takes. A longer one ends the connection, with 1009 to
  the server and an `Error` from `receive`. Without it the limit is 2 GB.
- `close` tells the server and waits for its answer, 10 seconds at most. Messages still on their way are
  dropped. The code is 1000 or 3000 to 4999, the reason 123 bytes at most (a `RangeError` otherwise).
  Closing again does nothing.
- `closeCode` and `closeReason` are the server's. 1005 stands for a close without a code, 1006 for a
  connection that ended without a close.
- Close every WebSocket, or declare it with `using`: one that is only dropped keeps its connection.
- Pings are answered while the program is in `receive`. On Linux nothing answers them in between.
- A string ends at its first 0, so `text()` of a message with a 0 byte ends there; `bytes()` has all of it.
- A WebSocket is for one thread at a time: one thread must not `send` while another is in `receive`.

## Platform implementation

`src/wrappers/`, with what they share in `websocket.h`:

- **Windows** (`websocket.cpp`): WinHTTP's WebSocket functions, used asynchronously: a synchronous one takes no
  receive timeout. A `receive` that runs out of time leaves WinHTTP's under way for the next.
- **Linux** (`websocket_linux.cpp`): libcurl makes the connection (name lookup, proxy, TLS), loaded on the
  first use as for `fetch`, and the protocol (RFC 6455) is written here. libcurl's own `curl_ws_*` functions
  are not used: they came with 7.86 and were experimental, off unless built in, before 8.11, and Ubuntu
  22.04 has 7.81.
- **Android and Emscripten** (`http_stub.cpp`): no network, so `connect` throws.

`tests/websocket.ts` talks to `scripts/websocket_test_server.py`, which `tests.ps1` and `tests.sh` start on
a free local port. It needs Python; without it the test is skipped.
