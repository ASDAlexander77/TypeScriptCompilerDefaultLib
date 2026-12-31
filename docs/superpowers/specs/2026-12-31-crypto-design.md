# crypto

**Status:** approved 2026-12-31.

## Why

A program that calls a web service needs tokens, checksums and signed requests, and the library has only `Math.random`,
which is no source of secrets.

## What

- `crypto.randomBytes(count)`: a `Uint8Array` from the system's secure generator. It throws when that fails, and never
  falls back to another.
- `crypto.randomUUID()`: version 4, lower case.
- `crypto.createHash("sha256")` and `crypto.createHmac("sha256", key)`: a `CryptoHash`, with `update(data)`, which can be
  called many times and gives the same object, `digest()` and `digestHex()`. Data and key are a string, as UTF-8, or a
  `Uint8Array`.
- `crypto.timingSafeEqual(a, b)`.

An error, as in Node: an algorithm it does not have, `update` or `digest` after `digest`, `timingSafeEqual` with two lengths.

Other than Node: `digestHex()` for `digest("hex")`, so that a function has one return type, and the class is `CryptoHash`.
A class of the library keeps a program from naming its own the same, and `Hash` is a name programs have.

Not there: encryption, public keys and password hashes, which are for an established library; SHA-1, SHA-512 and MD5;
`crypto.subtle`; `import ... from "crypto"`, as with `fs`.

## Approaches

1. **SHA-256 written here, random bytes from the system** (picked). One C++ file, the same on each system, and no library to
   link but bcrypt on Windows. It does not use the processor's SHA instructions.
2. The system's hashes: Windows has them, Linux would need OpenSSL.
3. All in TypeScript: slower, and random bytes need native code anyway.

The state of a hash is an array of the object, not a native handle: one that is never finished leaves nothing behind.

## Tests

`tests/crypto.ts` has the published vectors (FIPS 180-4, RFC 4231), the errors, the UUID's form and what random bytes can be
asked. `scripts/gen_crypto_cases.mjs` asks Node and writes `tests/crypto_cases.stdin`, each length around the edges of a block,
which `tests/crypto_cases.ts` checks, whole and in parts. With a number it writes as many random cases instead.
