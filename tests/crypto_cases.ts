// crypto's SHA-256 and HMAC against what Node gives: crypto_cases.stdin, which scripts/gen_crypto_cases.mjs writes.

function nibble(c: int): int {
    return c >= 97 ? c - 87 : c - 48;
}

function fromHex(text: string): Uint8Array {
    const bytes: u8[] = [];
    if (text != "-") {
        for (let i = 0; i < text.length; i += 2) {
            bytes.push(<u8>(nibble(<int>text.charCodeAt(i)) * 16 + nibble(<int>text.charCodeAt(i + 1))));
        }
    }

    return new Uint8Array(bytes);
}

function main() {
    let count = 0;
    let wrong = 0;
    for (const raw of new TextDecoder().decode(Stdio.readAll()).split("\n")) {
        const fields = raw.trim().split(" ");
        if (fields.length < 3) {
            continue;
        }

        const keyed = fields[0] == "hmac";
        const data = fromHex(fields[fields.length - 2]);
        const expected = fields[fields.length - 1];
        const key = fromHex(keyed ? fields[1] : "-");

        const whole = keyed ? crypto.createHmac("sha256", key) : crypto.createHash("sha256");
        const got = whole.update(data).digestHex();

        // the same in three parts, some of them empty
        const parts = keyed ? crypto.createHmac("sha256", key) : crypto.createHash("sha256");
        const first = (count * 7) % (data.length + 1);
        const second = first + (count * 13) % (data.length - first + 1);
        parts.update(data.slice(0, first));
        parts.update(data.slice(first, second));
        parts.update(data.slice(second, data.length));
        const inParts = parts.digestHex();

        count++;
        if (got != expected || inParts != expected) {
            wrong++;
            if (wrong <= 20) {
                console.log(`wrong: ${raw} -- got ${got}, in parts ${inParts}`);
            }
        }
    }

    console.log(`${count} cases, ${wrong} wrong`);
    assert(count > 200, "the cases were read");
    assert(wrong == 0, "as Node");
    console.log("ALL DONE");
}
