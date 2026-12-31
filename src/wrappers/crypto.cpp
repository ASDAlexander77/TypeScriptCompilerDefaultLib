// crypto (src/generics/lib.generics.ts): SHA-256 (FIPS 180-4), HMAC with it (RFC 2104), random bytes from the system, and
// a comparison whose time does not tell where two inputs differ.
//
// A hash's state is an array of the caller's, TSLANG_SHA256_STATE bytes, so there is no handle to free.

#include <cstddef>
#include <cstdint>
#include <cstring>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <bcrypt.h>
#pragma comment(lib, "bcrypt.lib")
#else
#include <sys/random.h>
#include <unistd.h>
#endif

#include "tslang_export.h"

namespace
{

constexpr size_t BLOCK = 64;
constexpr size_t DIGEST = 32;
// what lib.generics.ts makes the state's array of
constexpr size_t TSLANG_SHA256_STATE = 240;

struct Sha256
{
    uint32_t h[8];
    uint32_t used;
    uint64_t length;
    uint8_t block[BLOCK];
};

struct State
{
    Sha256 inner;
    // has the outer key's block already; for HMAC only
    Sha256 outer;
    uint32_t keyed;
};

static_assert(sizeof(State) <= TSLANG_SHA256_STATE, "lib.generics.ts gives the state too few bytes");

const uint32_t K[64] = {
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2};

inline uint32_t rotate(uint32_t x, int n)
{
    return (x >> n) | (x << (32 - n));
}

// The compiler may leave out a memset of what is not read again; it keeps this one.
void wipe(void *data, size_t count)
{
    volatile uint8_t *p = static_cast<volatile uint8_t *>(data);
    while (count-- > 0)
    {
        *p++ = 0;
    }
}

void compress(uint32_t h[8], const uint8_t *p, size_t blocks)
{
    uint32_t w[64];
    for (; blocks > 0; blocks--, p += BLOCK)
    {
        for (int i = 0; i < 16; i++)
        {
            w[i] = static_cast<uint32_t>(p[i * 4]) << 24 | static_cast<uint32_t>(p[i * 4 + 1]) << 16 |
                   static_cast<uint32_t>(p[i * 4 + 2]) << 8 | static_cast<uint32_t>(p[i * 4 + 3]);
        }

        for (int i = 16; i < 64; i++)
        {
            const uint32_t s0 = rotate(w[i - 15], 7) ^ rotate(w[i - 15], 18) ^ (w[i - 15] >> 3);
            const uint32_t s1 = rotate(w[i - 2], 17) ^ rotate(w[i - 2], 19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }

        uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
        for (int i = 0; i < 64; i++)
        {
            const uint32_t t1 =
                k + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i];
            const uint32_t t2 = (rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
            k = g;
            g = f;
            f = e;
            e = d + t1;
            d = c;
            c = b;
            b = a;
            a = t1 + t2;
        }

        h[0] += a;
        h[1] += b;
        h[2] += c;
        h[3] += d;
        h[4] += e;
        h[5] += f;
        h[6] += g;
        h[7] += k;
    }

    // the first words are the data itself, a key's among them
    wipe(w, sizeof(w));
}

void start(Sha256 &s)
{
    static const uint32_t initial[8] = {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
                                        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
    memset(&s, 0, sizeof(s));
    memcpy(s.h, initial, sizeof(initial));
}

void add(Sha256 &s, const uint8_t *data, size_t count)
{
    // memcpy takes no null pointer, not even for 0 bytes
    if (count == 0)
    {
        return;
    }

    s.length += count;
    if (s.used > 0)
    {
        const size_t room = BLOCK - s.used;
        const size_t taken = count < room ? count : room;
        memcpy(s.block + s.used, data, taken);
        s.used += static_cast<uint32_t>(taken);
        data += taken;
        count -= taken;
        if (s.used < BLOCK)
        {
            return;
        }

        compress(s.h, s.block, 1);
        s.used = 0;
    }

    compress(s.h, data, count / BLOCK);
    data += count / BLOCK * BLOCK;
    count %= BLOCK;
    if (count > 0)
    {
        memcpy(s.block, data, count);
        s.used = static_cast<uint32_t>(count);
    }
}

void finish(Sha256 &s, uint8_t digest[DIGEST])
{
    const uint64_t bits = s.length * 8;
    s.block[s.used++] = 0x80;
    if (s.used > BLOCK - 8)
    {
        memset(s.block + s.used, 0, BLOCK - s.used);
        compress(s.h, s.block, 1);
        s.used = 0;
    }

    memset(s.block + s.used, 0, BLOCK - 8 - s.used);
    for (int i = 0; i < 8; i++)
    {
        s.block[BLOCK - 1 - i] = static_cast<uint8_t>(bits >> (8 * i));
    }

    compress(s.h, s.block, 1);
    for (int i = 0; i < 8; i++)
    {
        digest[i * 4] = static_cast<uint8_t>(s.h[i] >> 24);
        digest[i * 4 + 1] = static_cast<uint8_t>(s.h[i] >> 16);
        digest[i * 4 + 2] = static_cast<uint8_t>(s.h[i] >> 8);
        digest[i * 4 + 3] = static_cast<uint8_t>(s.h[i]);
    }
}

} // namespace

extern "C"
{

// `keyLength` is -1 for a plain hash, and else this is an HMAC
TSLANG_EXPORT void tslang_sha256_start(void *state, const void *key, int keyLength)
{
    State s;
    memset(&s, 0, sizeof(s));
    start(s.inner);
    if (keyLength >= 0)
    {
        uint8_t block[BLOCK] = {};
        if (static_cast<size_t>(keyLength) > BLOCK)
        {
            Sha256 shorter;
            start(shorter);
            add(shorter, static_cast<const uint8_t *>(key), static_cast<size_t>(keyLength));
            finish(shorter, block);
            wipe(&shorter, sizeof(shorter));
        }
        else if (keyLength > 0)
        {
            memcpy(block, key, static_cast<size_t>(keyLength));
        }

        for (uint8_t &b : block)
        {
            b ^= 0x36;
        }

        add(s.inner, block, BLOCK);
        for (uint8_t &b : block)
        {
            b ^= 0x36 ^ 0x5c;
        }

        start(s.outer);
        add(s.outer, block, BLOCK);
        s.keyed = 1;
        wipe(block, sizeof(block));
    }

    // copied, as the caller's array need not be aligned for State
    memcpy(state, &s, sizeof(s));
    wipe(&s, sizeof(s));
}

TSLANG_EXPORT void tslang_sha256_update(void *state, const void *data, int count)
{
    State s;
    memcpy(&s, state, sizeof(s));
    add(s.inner, static_cast<const uint8_t *>(data), static_cast<size_t>(count));
    memcpy(state, &s, sizeof(s));
    wipe(&s, sizeof(s));
}

// Writes 32 bytes, and leaves zeros for the state.
TSLANG_EXPORT void tslang_sha256_finish(void *state, void *digest)
{
    State s;
    memcpy(&s, state, sizeof(s));
    uint8_t result[DIGEST];
    finish(s.inner, result);
    if (s.keyed != 0)
    {
        add(s.outer, result, DIGEST);
        finish(s.outer, result);
    }

    memcpy(digest, result, DIGEST);
    wipe(&s, sizeof(s));
    wipe(state, sizeof(s));
}

// 0, or -1 when the system gives none: the caller then throws.
TSLANG_EXPORT int tslang_random_bytes(void *buffer, int count)
{
    if (count <= 0)
    {
        return 0;
    }

#ifdef _WIN32
    const NTSTATUS status = BCryptGenRandom(nullptr, static_cast<PUCHAR>(buffer), static_cast<ULONG>(count),
                                            BCRYPT_USE_SYSTEM_PREFERRED_RNG);
    return status >= 0 ? 0 : -1;
#else
    // getentropy gives at most 256 bytes a call, and all of them or an error
    uint8_t *p = static_cast<uint8_t *>(buffer);
    size_t left = static_cast<size_t>(count);
    while (left > 0)
    {
        const size_t part = left < 256 ? left : 256;
        if (getentropy(p, part) != 0)
        {
            return -1;
        }

        p += part;
        left -= part;
    }

    return 0;
#endif
}

TSLANG_EXPORT int tslang_equal_bytes(const void *a, const void *b, int count)
{
    // volatile: no leaving early once a difference is seen
    const volatile uint8_t *x = static_cast<const volatile uint8_t *>(a);
    const volatile uint8_t *y = static_cast<const volatile uint8_t *>(b);
    uint32_t difference = 0;
    for (int i = 0; i < count; i++)
    {
        const uint32_t left = x[i];
        const uint32_t right = y[i];
        difference |= left ^ right;
    }

    return difference == 0 ? 1 : 0;
}
}
