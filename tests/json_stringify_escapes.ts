// not own: one text is given to several members of a literal, which own moves
// JSON.stringify's writer (TypeScriptCompiler#2565): names and texts with escapes at the start, in the middle and
// at the end, a text longer than the writer's first room, and the same with a `space`

function main() {
    const plain = { id: 7, name: "abc", tags: ["x", "y", "z"], pos: { x: 1.5, y: -2 } };
    assert(JSON.stringify(plain) == '{"id":7,"name":"abc","tags":["x","y","z"],"pos":{"x":1.5,"y":-2}}', "plain");

    const escaped = { 'a"b': 'q"', "back\\slash": "\\x", "line\nbreak": "\ttab", "": "", "end\r": "\u0001z\u001f" };
    assert(JSON.stringify(escaped) == '{"a\\"b":"q\\"","back\\\\slash":"\\\\x","line\\nbreak":"\\ttab","":"","end\\r":"\\u0001z\\u001f"}', "escapes");

    assert(JSON.stringify(["\"", "\\", "\b\f\n\r\t", "a\"", "\"a", "a\"b\"c"]) == '["\\"","\\\\","\\b\\f\\n\\r\\t","a\\"","\\"a","a\\"b\\"c"]', "texts with escapes");
    assert(JSON.stringify({ "ключ": "значение", "é": "ü€" }) == '{"ключ":"значение","é":"ü€"}', "past ASCII");

    // longer than the first room, and grown more than once
    let long = "";
    for (let i = 0; i < 400; i++) long += i % 7 == 0 ? '"' : "k";
    const text = JSON.stringify({ a: long, b: [long, long], [long]: 1 });
    let quotes = 0;
    for (let i = 0; i < text.length; i++) if (text[i] == "\\") quotes++;
    assert(quotes == 4 * 58 && text.length == 4 * (400 + 58 + 2) + 17, "a long text");
    assert(text.startsWith('{"a":"\\"kkkkkk\\"k') && text.endsWith('\\"kkkkkk\\"":1}'), "its ends");

    const numbers = { zero: 0, minus: -5, big: 123456789, bigger: 1234567890123, small: 1e-7, half: -0.5, none: NaN, inf: Infinity };
    assert(JSON.stringify(numbers) == '{"zero":0,"minus":-5,"big":123456789,"bigger":1234567890123,"small":1e-7,"half":-0.5,"none":null,"inf":null}', "numbers");

    assert(JSON.stringify({ a: 1, 'b"': [true, false], c: { x: "y" }, e: ["p", "q"] }, null, 2) ==
        '{\n  "a": 1,\n  "b\\"": [\n    true,\n    false\n  ],\n  "c": {\n    "x": "y"\n  },\n  "e": [\n    "p",\n    "q"\n  ]\n}', "spaced");
    assert(JSON.stringify([[1], [2, 3]], null, "\t") == '[\n\t[\n\t\t1\n\t],\n\t[\n\t\t2,\n\t\t3\n\t]\n]', "spaced arrays");

    // many members: the first room is passed while a key is written
    const wide: Record<string, number> = {};
    for (let i = 0; i < 100; i++) wide["member_number_" + i] = i;
    const wideText = JSON.stringify(wide);
    assert(wideText.length == 2181 && wideText.startsWith('{"member_number_0":0,"member_number_1":1,') && wideText.endsWith(',"member_number_99":99}'), "many members");

    print("ALL DONE");
}
