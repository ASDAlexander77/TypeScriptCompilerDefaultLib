// Writes the cases tests/crypto_cases.ts checks: what Node's crypto gives.
//   node scripts/gen_crypto_cases.mjs > tests/crypto_cases.stdin
//   node scripts/gen_crypto_cases.mjs 5000 [seed]     as many random cases, for a wide comparison by hand
// A line is "hash <data> <digest>" or "hmac <key> <data> <digest>", in hex, "-" for nothing.
import { createHash, createHmac } from "node:crypto";

let state = Number(process.argv[3] ?? 1) >>> 0;
function next(limit) {
    // mulberry32, so that a seed gives the same cases again
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) % limit;
}

const bytes = (count) => Buffer.from(Array.from({ length: count }, () => next(256)));
const hex = (data) => (data.length > 0 ? data.toString("hex") : "-");
const lines = [];
const hash = (data) => lines.push(`hash ${hex(data)} ${createHash("sha256").update(data).digest("hex")}`);
const hmac = (key, data) => lines.push(`hmac ${hex(key)} ${hex(data)} ${createHmac("sha256", key).update(data).digest("hex")}`);

const count = Number(process.argv[2] ?? 0);
if (count > 0) {
    for (let i = 0; i < count; i++) {
        if (next(2) == 0) {
            hash(bytes(next(400)));
        } else {
            hmac(bytes(next(200)), bytes(next(300)));
        }
    }
} else {
    // a block is 64 bytes, and its end holds 9 bytes of padding
    for (let length = 0; length <= 130; length++) {
        hash(bytes(length));
    }

    hash(bytes(1000));
    hash(bytes(4096));
    for (let length = 0; length <= 130; length++) {
        hmac(bytes(length), bytes(20));
    }

    for (let length = 0; length <= 130; length += 5) {
        hmac(bytes(32), bytes(length));
    }
}

process.stdout.write(lines.join("\n") + "\n");
