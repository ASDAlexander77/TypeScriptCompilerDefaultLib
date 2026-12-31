# crypto: random bytes, UUIDs, SHA-256 and HMAC

A global namespace with Node's names. Nothing is imported.

```ts
const token = crypto.randomBytes(32);            // Uint8Array
const id = crypto.randomUUID();                  // version 4, "3f0c8f3e-..."

const sum = crypto.createHash("sha256").update("some text").digestHex();
```

Data that comes in parts goes in with one `update` each:

```ts
const hash = crypto.createHash("sha256");
hash.update(part1);
hash.update(part2);
const bytes = hash.digest();                     // 32 bytes
```

A signed request, and the check of one:

```ts
const mac = crypto.createHmac("sha256", key).update(body).digest();
if (!crypto.timingSafeEqual(mac, received)) {
    throw new Error("not signed with our key");
}
```

- `update` and the key of `createHmac` take a string, as its UTF-8, or a `Uint8Array`. A string ends at its first 0, so
  bytes that are not text go in as a `Uint8Array`.
- The algorithm is `"sha256"`; another is an error. So is `update` or `digest` after `digest`.
- `timingSafeEqual` takes a time that does not tell where the two differ, as a loop of one's own would. Two lengths are a
  `RangeError`: check the length first when the other side chooses it.
- `randomBytes` and `randomUUID` take from the system's secure generator (`BCryptGenRandom`, `getentropy`) and throw when
  it fails. `Math.random` is not for tokens or keys.

## Other than Node

- `digestHex()` is Node's `digest("hex")`.
- The class is `CryptoHash`, so that a program can have a `Hash` of its own.
- Not there: encryption, public keys, SHA-1, SHA-512, MD5, `crypto.subtle` and `import ... from "crypto"`.

## Limits

- **Not for passwords.** SHA-256 is fast, so a stolen list of hashes is guessed quickly. Passwords need a slow hash, such as
  Argon2 or bcrypt, which is not here.
- SHA-256 is written in portable C++ (`src/wrappers/crypto.cpp`) and does not use the processor's SHA instructions: about
  250 MB a second on a desktop, a tenth of Node's.
