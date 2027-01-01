// a string keeps its hash (TypeScriptCompiler#2564): a literal's is found by the compiler, any other's here
const literals = ["", "a", "ab", "abc", "abcd", "abcde", "abcdef", "abcdefg", "abcdefgh", "abcdefghi", "abcdefghijk", "abcdefghijkl",
    "abcdefghijklmno", "abcdefghijklmnop", "abcdefghijklmnopqrstuvw", "abcdefghijklmnopqrstuvwxyz012345", "привет", "é", "éé"];

function made(text: string) {
    let result = "";
    for (let i = 0; i < text.length; i++) {
        result += text[i];
    }

    return result;
}

function literalAndMade() {
    const byText = new Map<string, number>();
    literals.forEach((text, i) => byText.set(text, i));
    let wrong = 0;
    for (let i = 0; i < literals.length; i++) {
        const copy = made(literals[i]);
        if (byText.get(copy) != i || byText.get(copy) != i) {
            wrong++;
        }
    }

    console.log("literals", literals.length, byText.size, wrong);
}

function keysOfEveryLength() {
    const seen = new Set<string>();
    let wrong = 0;
    let text = "";
    for (let i = 0; i < 200; i++) {
        text += "y";
        // the same text grown in place: the hash of the shorter one is not its hash
        if (seen.has(text)) {
            wrong++;
        }

        seen.add(text);
        if (!seen.has("y".repeat(i + 1))) {
            wrong++;
        }
    }

    console.log("lengths", seen.size, wrong);
}

function dictionary() {
    const values: { [key: string]: number } = {};
    for (let i = 0; i < 1000; i++) {
        values["key" + i] = i;
    }

    let wrong = 0;
    for (let i = 0; i < 1000; i++) {
        if (values[`key${i}`] != i) {
            wrong++;
        }
    }

    console.log("dictionary", Object.keys(values).length, wrong);
}

function pieces() {
    const counts = new Map<string, number>();
    for (const word of "one two three two three three".split(" ")) {
        counts.set(word, (counts.get(word) ?? 0) + 1);
    }

    console.log("pieces", counts.get("one"), counts.get("two"), counts.get("three"), counts.get("ONE".toLowerCase()), counts.get(" two ".trim()),
        counts.get("a-three".substring(2)), counts.get(JSON.parse<string>("\"three\"")), counts.get(String.fromCharCode(116, 119, 111)));
}

literalAndMade();
keysOfEveryLength();
dictionary();
pieces();
console.log("ALL DONE");
