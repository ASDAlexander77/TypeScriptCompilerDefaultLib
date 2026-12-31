// crypto: the published vectors, random bytes, UUIDs, timingSafeEqual, and what throws.

function sha(text: string): string {
    return crypto.createHash("sha256").update(text).digestHex();
}

function filled(count: int, value: int): Uint8Array {
    const bytes: u8[] = [];
    for (let i = 0; i < count; i++) {
        bytes.push(<u8>value);
    }

    return new Uint8Array(bytes);
}

function hashes() {
    // FIPS 180-4's examples
    assert(sha("") == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", "empty");
    assert(sha("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "abc");
    assert(sha("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq") == "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1", "two blocks");
    const million = crypto.createHash("sha256");
    const part = filled(1000, 97);
    for (let i = 0; i < 1000; i++) {
        million.update(part);
    }

    assert(million.digestHex() == "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0", "a million a");

    // a string is its UTF-8, and nothing hashed is the empty text
    assert(sha("é") == crypto.createHash("sha256").update(new Uint8Array([0xC3, 0xA9])).digestHex(), "UTF-8");
    assert(crypto.createHash("sha256").digestHex() == sha(""), "no update");
    assert(crypto.createHash("SHA-256").update("abc").digestHex() == sha("abc"), "the name as it is also written");

    const bytes = crypto.createHash("sha256").update("abc").digest();
    assert(bytes.length == 32 && bytes[0] == 0xBA && bytes[31] == 0xAD, "bytes");

    // two at a time do not mix
    const a = crypto.createHash("sha256");
    const b = crypto.createHash("sha256");
    a.update("a");
    b.update("x");
    a.update("bc");
    b.update("y");
    assert(a.digestHex() == sha("abc") && b.digestHex() == sha("xy"), "two at a time");
}

function hmacs() {
    // RFC 4231: 1, 2, 3, 6 and 7
    assert(crypto.createHmac("sha256", filled(20, 0x0b)).update("Hi There").digestHex() == "b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7", "case 1");
    assert(crypto.createHmac("sha256", "Jefe").update("what do ya want for nothing?").digestHex() == "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843", "case 2");
    assert(crypto.createHmac("sha256", filled(20, 0xaa)).update(filled(50, 0xdd)).digestHex() == "773ea91e36800e46854db8ebd09181a72959098b3ef8c122d9635514ced565fe", "case 3");
    assert(crypto.createHmac("sha256", filled(131, 0xaa)).update("Test Using Larger Than Block-Size Key - Hash Key First").digestHex() == "60e431591ee0b67f0d8a26aacbf5b77f8e0bc6213728c5140546040f0ee37f54", "case 6");
    assert(crypto.createHmac("sha256", filled(131, 0xaa)).update("This is a test using a larger than block-size key and a larger than block-size data. The key needs to be hashed before being used by the HMAC algorithm.").digestHex() == "9b09ffa71b942fcb27635fbcd5b0e944bfdc63644f0713938a7f51535c3a35e2", "case 7");

    // the key is not taken from the caller
    const key = "k" + "ey";
    const mac = crypto.createHmac("sha256", key).update("The quick brown fox jumps over the lazy dog").digestHex();
    assert(mac == "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8" && key == "key", "a string as key");
}

function random() {
    for (const count of [0, 1, 16, 255, 256, 257, 1000, 100000]) {
        assert(crypto.randomBytes(count).length == count, `${count} bytes`);
    }

    // Each value comes up: one that does not in 100000 bytes has a chance of 10^-168. The end is filled too.
    const bytes = crypto.randomBytes(100000);
    const seen: int[] = [];
    for (let i = 0; i < 256; i++) {
        seen.push(0);
    }

    for (let i = 0; i < bytes.length; i++) {
        seen[<int>bytes[i]]++;
    }

    let missing = 0;
    for (const times of seen) {
        if (times == 0) {
            missing++;
        }
    }

    assert(missing == 0, "each value comes up");
    let zeros = 0;
    for (let i = bytes.length - 32; i < bytes.length; i++) {
        if (bytes[i] == 0) {
            zeros++;
        }
    }

    assert(zeros < 32, "the end is filled");
    assert(!crypto.timingSafeEqual(crypto.randomBytes(16), crypto.randomBytes(16)), "other bytes each time");
}

function uuids() {
    const known = new Set<string>();
    for (let n = 0; n < 1000; n++) {
        const id = crypto.randomUUID();
        assert(id.length == 36, "36 characters");
        for (let i = 0; i < 36; i++) {
            const c = <int>id.charCodeAt(i);
            if (i == 8 || i == 13 || i == 18 || i == 23) {
                assert(c == 45, "a dash");
            } else {
                assert((c >= 48 && c <= 57) || (c >= 97 && c <= 102), "a lower case digit");
            }
        }

        assert(id.substring(14, 15) == "4", "version 4");
        assert("89ab".includes(id.substring(19, 20)), "the variant");
        known.add(id);
    }

    assert(known.size == 1000, "no two alike");
}

function equal() {
    const a = new Uint8Array([1, 2, 3]);
    assert(crypto.timingSafeEqual(a, new Uint8Array([1, 2, 3])), "equal");
    assert(!crypto.timingSafeEqual(a, new Uint8Array([1, 2, 4])), "the last byte");
    assert(!crypto.timingSafeEqual(a, new Uint8Array([129, 2, 3])), "the highest bit of the first");
    assert(crypto.timingSafeEqual(new Uint8Array([]), new Uint8Array([])), "two empty ones");
}

function throwing() {
    let thrown = 0;
    try {
        crypto.createHash("md5");
    } catch (e: Error) {
        assert(e.message == "Digest method not supported: md5", "names it");
        thrown++;
    }

    try {
        crypto.createHmac("sha512", "key");
    } catch (e: Error) {
        thrown++;
    }

    const hash = crypto.createHash("sha256").update("abc");
    hash.digest();
    try {
        hash.update("d");
    } catch (e: Error) {
        thrown++;
    }

    try {
        hash.digestHex();
    } catch (e: Error) {
        thrown++;
    }

    try {
        crypto.timingSafeEqual(new Uint8Array([1]), new Uint8Array([1, 2]));
    } catch (e: RangeError) {
        thrown++;
    }

    try {
        crypto.randomBytes(-1);
    } catch (e: RangeError) {
        thrown++;
    }

    assert(thrown == 6, "all six throw");
}

// A program's own Hash and crypto are its own.
class Hash {
    constructor(public n: int) {}
}

function named(crypto: string): int {
    return crypto.length;
}

function main() {
    hashes();
    hmacs();
    random();
    uuids();
    equal();
    throwing();
    assert(named("mine") == 4 && new Hash(3).n == 3, "own names");
    console.log("ALL DONE");
}
