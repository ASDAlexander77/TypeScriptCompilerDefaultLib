// Math.random gives all 53 bits of a double's fraction (#213): it was 45 bits, from three calls of rand()
function main() {
    const count = 20000;
    const scale = 9007199254740992.0; // 2^53
    let odd = 0, lowByteOr = 0, equalToLast = 0, last = -1.0;
    const buckets: int[] = [];
    for (let i = 0; i < 16; i++) buckets.push(0);
    for (let i = 0; i < count; i++) {
        const r = Math.random();
        assert(r >= 0 && r < 1, "in [0, 1)");
        const bits = r * scale;
        assert(bits == Math.floor(bits), "a multiple of 2^-53");
        // (the lowest bits: with 45 random bits the last 8 of the 53 were always 0)
        const low = <int>(bits - Math.floor(bits / 256) * 256);
        if (low % 2 == 1) odd++;
        lowByteOr = lowByteOr | low;
        if (r == last) equalToLast++;
        last = r;
        buckets[<int>(r * 16)]++;
    }

    assert(odd > count * 0.45 && odd < count * 0.55, "the last bit is a coin");
    assert(lowByteOr == 255, "every one of the low bits is set in some number");
    assert(equalToLast == 0, "no number twice in a row");
    for (let i = 0; i < 16; i++) {
        assert(buckets[i] > count / 16 * 0.85 && buckets[i] < count / 16 * 1.15, "spread evenly");
    }

    console.log("ALL DONE");
}
