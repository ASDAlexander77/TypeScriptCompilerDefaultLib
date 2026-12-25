// The library's regular expression engine (TypeScriptCompilerDefaultLib#212): what exec finds, with its groups, and what a
// global replace and a split give, for patterns of every kind the engine has. The expected results are Node's (they are
// written by a script from what Node gives).
function found(re: RegExp, s: string): string {
    const m = re.exec(s);
    if (m == null) return "null";
    let r = m.index + ":";
    for (let i = 0; i < m.length; i++) {
        const part = m[i];
        r += (i > 0 ? "|" : "") + (part === undefined ? "~" : part);
    }

    return r;
}

const cases: [string, string, string, string, string, string][] = [
    ["abc", "", "xxabcxx", "2:abc", "xx[abc]xx", "xx\u0001xx"],
    ["abc", "i", "xxABCxx", "2:ABC", "xx[ABC]xx", "xx\u0001xx"],
    ["a.c", "", "a\nc abc", "4:abc", "a\nc [abc]", "a\nc \u0001"],
    ["a.c", "s", "a\nc abc", "0:a\nc", "[a\nc] [abc]", "\u0001 \u0001"],
    ["[a-c]+", "", "zzabcabz", "2:abcab", "zz[abcab]z", "zz\u0001z"],
    ["[^a-c]+", "", "abxyzab", "2:xyz", "ab[xyz]ab", "ab\u0001ab"],
    ["[\\d\\s]+", "", "ab 12 3x", "2: 12 3", "ab[ 12 3]x", "ab\u0001x"],
    ["[a\\-z]+", "", "b-a-z", "1:-a-z", "b[-a-z]", "b\u0001"],
    ["[]a]", "", "a", "null", "a", "a"],
    ["[^]", "", "\n", "0:\n", "[\n]", "\u0001"],
    ["\\d+\\.\\d*", "", "v 3.14 and 2.", "2:3.14", "v [3.14] and [2.]", "v \u0001 and \u0001"],
    ["\\w+@\\w+\\.com", "i", "Mail Bob@Example.COM now", "5:Bob@Example.COM", "Mail [Bob@Example.COM] now", "Mail \u0001 now"],
    ["[A-Z][a-z]+", "", "hello World", "6:World", "hello [World]", "hello \u0001"],
    ["\\x41\\u0042\\t", "", "zAB\t", "1:AB\t", "z[AB\t]", "z\u0001"],
    ["\\cJ", "", "a\nb", "1:\n", "a[\n]b", "a\u0001b"],
    ["a{2}", "", "caaab", "1:aa", "c[aa]ab", "c\u0001ab"],
    ["a{2,}", "", "caaaab", "1:aaaa", "c[aaaa]b", "c\u0001b"],
    ["a{2,3}", "", "caaaab", "1:aaa", "c[aaa]ab", "c\u0001ab"],
    ["a{,3}", "", "a{,3}", "0:a{,3}", "[a{,3}]", "\u0001"],
    ["x{", "", "ax{b", "1:x{", "a[x{]b", "a\u0001b"],
    ["\\/\\*.*?\\*\\/", "", "a /* b */ c /* d */", "2:/* b */", "a [/* b */] c [/* d */]", "a \u0001 c \u0001"],
    ["\\d+7", "", "a12377b", "1:12377", "a[12377]b", "a\u0001b"],
    ["\\d+\\d", "", "12345", "0:12345", "[12345]", "\u0001"],
    ["\\d*?7", "", "12377", "0:1237", "[1237][7]", "\u0001\u0001"],
    ["\\w+\\d", "", "abc123 ", "0:abc123", "[abc123] ", "\u0001 "],
    ["a*a", "", "aaaa", "0:aaaa", "[aaaa]", "\u0001"],
    ["a+?a", "", "aaaa", "0:aa", "[aa][aa]", "\u0001\u0001"],
    ["a??a", "", "aa", "0:a", "[a][a]", "\u0001\u0001"],
    ["[ab]*b", "", "ababa", "0:abab", "[abab]a", "\u0001a"],
    [".*b", "", "aabab c", "0:aabab", "[aabab] c", "\u0001 c"],
    [".*?b", "", "aabab c", "0:aab", "[aab][ab] c", "\u0001\u0001 c"],
    ["\\s*\\w+\\s*=", "", "  key  = value", "0:  key  =", "[  key  =] value", "\u0001 value"],
    ["a{2,4}?a", "", "aaaaaa", "0:aaa", "[aaa][aaa]", "\u0001\u0001"],
    ["(?:ab)*", "", "ababab", "0:ababab", "[ababab][]", "\u0001"],
    ["(?:ab)+?b", "", "ababb", "0:ababb", "[ababb]", "\u0001"],
    ["(?:a|ab)(?:c|bcd)(?:d*)", "", "abcd", "0:abcd", "[abcd]", "\u0001"],
    ["x*", "", "abc", "0:", "[]a[]b[]c[]", "a\u0001b\u0001c"],
    ["(?:a*)*b", "", "aaab", "0:aaab", "[aaab]", "\u0001"],
    ["(?:a*)+", "", "b", "0:", "[]b[]", "b"],
    ["(?:a?)*?b", "", "aab", "0:aab", "[aab]", "\u0001"],
    ["(\\d+)-(\\d+)", "", "ab 12-345 c", "3:12-345|12|345", "ab [12-345] c", "ab \u000112\u0001345\u0001 c"],
    ["(a)|(b)", "", "b", "0:b|~|b", "[b]", "\u0001\u0001b\u0001"],
    ["(a)?b", "", "b", "0:b|~", "[b]", "\u0001\u0001"],
    ["(a)*b", "", "aab", "0:aab|a", "[aab]", "\u0001a\u0001"],
    ["(a|ab)(c|bcd)", "", "abcd", "0:abcd|a|bcd", "[abcd]", "\u0001a\u0001bcd\u0001"],
    ["((a)|(b))+", "", "ab", "0:ab|b|~|b", "[ab]", "\u0001b\u0001\u0001b\u0001"],
    ["(?:(a)|b)+", "", "ab", "0:ab|~", "[ab]", "\u0001\u0001"],
    ["(a*)*", "", "aa", "0:aa|aa", "[aa][]", "\u0001aa\u0001"],
    ["(a*)+", "", "aa", "0:aa|aa", "[aa][]", "\u0001aa\u0001"],
    ["(z)((a+)?(b+)?(c))*", "", "zaacbbbcac", "0:zaacbbbcac|z|ac|a|~|c", "[zaacbbbcac]", "\u0001z\u0001ac\u0001a\u0001\u0001c\u0001"],
    ["(?<y>\\d{4})-(?<m>\\d\\d)", "", "on 2024-05-17", "3:2024-05|2024|05", "on [2024-05]-17", "on \u00012024\u000105\u0001-17"],
    ["(a)(b)?(c)?", "", "ac", "0:ac|a|~|c", "[ac]", "\u0001a\u0001\u0001c\u0001"],
    ["(\\w+)\\s(\\w+)", "", "hello big world", "0:hello big|hello|big", "[hello big] world", "\u0001hello\u0001big\u0001 world"],
    ["^(?:(\\d+)\\.)?(\\d+)$", "", "42", "0:42|~|42", "[42]", "\u0001\u000142\u0001"],
    ["((x)|(y))*z", "", "xyz", "0:xyz|y|~|y", "[xyz]", "\u0001y\u0001\u0001y\u0001"],
    ["(a+)\\1", "", "aaaa", "0:aaaa|aa", "[aaaa]", "\u0001aa\u0001"],
    ["(\\w)\\1", "", "hello", "2:ll|l", "he[ll]o", "he\u0001l\u0001o"],
    ["(a)\\1", "i", "aA", "0:aA|a", "[aA]", "\u0001a\u0001"],
    ["(?<q>['\"]).*?\\k<q>", "", "say 'hi' \"yo\"", "4:'hi'|'", "say ['hi'] [\"yo\"]", "say \u0001'\u0001 \u0001\"\u0001"],
    ["(a)?\\1b", "", "b", "0:b|~", "[b]", "\u0001\u0001"],
    ["(?:(a)|b)\\1", "", "ba", "0:b|~", "[b]a", "\u0001\u0001a"],
    ["(\\d)(\\d)\\2\\1", "", "x1221y", "1:1221|1|2", "x[1221]y", "x\u00011\u00012\u0001y"],
    ["^abc", "", "abcabc", "0:abc", "[abc]abc", "\u0001abc"],
    ["abc$", "", "abcabc", "3:abc", "abc[abc]", "abc\u0001"],
    ["^b", "", "a\nb", "null", "a\nb", "a\nb"],
    ["^b", "m", "a\nb", "2:b", "a\n[b]", "a\n\u0001"],
    ["a$", "m", "a\nb", "0:a", "[a]\nb", "\u0001\nb"],
    ["^$", "m", "a\n\nb", "2:", "a\n[]\nb", "a\n\u0001\nb"],
    ["\\bfoo\\b", "", "a foo, food", "2:foo", "a [foo], food", "a \u0001, food"],
    ["\\Boo\\B", "", "foo fooo", "5:oo", "foo f[oo]o", "foo f\u0001o"],
    ["\\b", "", "  ab", "2:", "  []ab[]", "  \u0001ab"],
    ["^", "", "abc", "0:", "[]abc", "abc"],
    ["$", "", "abc", "3:", "abc[]", "abc"],
    ["^\\s+|\\s+$", "", "  ab  ", "0:  ", "[  ]ab[  ]", "\u0001ab\u0001"],
    ["\\b\\w", "", "hello world", "0:h", "[h]ello [w]orld", "\u0001ello \u0001orld"],
    ["a(?=b)", "", "acab", "2:a", "ac[a]b", "ac\u0001b"],
    ["a(?!b)", "", "abac", "2:a", "ab[a]c", "ab\u0001c"],
    ["(?<=\\$)\\d+", "", "cost $42", "6:42", "cost $[42]", "cost $\u0001"],
    ["(?<!\\$)\\b\\d+", "", "$42 17", "4:17", "$42 [17]", "$42 \u0001"],
    ["(?=(a+))a*b\\1", "", "baaabac", "3:aba|a", "baa[aba]c", "baa\u0001a\u0001c"],
    ["(?<=(\\d)(\\d))x", "", "12x", "2:x|1|2", "12[x]", "12\u00011\u00012\u0001"],
    ["(?<=a+)b", "", "aab", "2:b", "aa[b]", "aa\u0001"],
    ["(?<=\\b)a", "", "ba a", "3:a", "ba [a]", "ba \u0001"],
    ["(?!a)\\w+", "", "abc", "1:bc", "a[bc]", "a\u0001"],
    ["\\w+(?<!c)", "", "abc", "0:ab", "[ab]c", "\u0001c"],
    ["(?<=^|,)\\w+", "", "a,b", "0:a", "[a],[b]", "\u0001,\u0001"],
    ["(?=.*\\d)(?=.*[a-z]).{4,}", "", "ab1c", "0:ab1c", "[ab1c]", "\u0001"],
    ["(?<=(a|bc)+)d", "", "abcd", "3:d|a", "abc[d]", "abc\u0001a\u0001"],
    ["(?<=\\1(a))b", "", "aab", "2:b|a", "aa[b]", "aa\u0001a\u0001"],
    ["(?<![a-z])\\d(?!\\d)", "", "a1 22 3", "4:2", "a1 2[2] [3]", "a1 2\u0001 \u0001"],
    ["cat|dog|bird", "", "a bird, a dog", "2:bird", "a [bird], a [dog]", "a \u0001, a \u0001"],
    ["a|ab|abc", "", "abc", "0:a", "[a]bc", "\u0001bc"],
    ["(?:abc|ab|a)$", "", "ab", "0:ab", "[ab]", "\u0001"],
    ["|a", "", "a", "0:", "[]a[]", "a"],
    ["a||b", "", "b", "0:", "[]b[]", "b"],
    ["(?:x|)y", "", "y", "0:y", "[y]", "\u0001"],
    ["get|getter", "i", "GETTER", "0:GET", "[GET]TER", "\u0001TER"],
    ["[a-c]+", "i", "xABCabcD", "1:ABCabc", "x[ABCabc]D", "x\u0001D"],
    ["[^a-c]+", "i", "ABxYzC", "2:xYz", "AB[xYz]C", "AB\u0001C"],
    ["straße|k", "i", "K", "0:K", "[K]", "\u0001"],
    ["\\w+", "i", "Ab_9", "0:Ab_9", "[Ab_9]", "\u0001"],
    ["z", "i", "Z", "0:Z", "[Z]", "\u0001"],
];

function main() {
    let failed = 0;
    for (const [pattern, flags, text, expected, replaced, parts] of cases) {
        const got = found(new RegExp(pattern, flags), text);
        if (got != expected) {
            console.log("exec /" + pattern + "/" + flags, "on", JSON.stringify(text), "gave", JSON.stringify(got), "not", JSON.stringify(expected));
            failed++;
        }

        const gotReplaced = text.replace(new RegExp(pattern, flags + "g"), "[$&]");
        if (gotReplaced != replaced) {
            console.log("replace /" + pattern + "/" + flags + "g", "on", JSON.stringify(text), "gave", JSON.stringify(gotReplaced), "not", JSON.stringify(replaced));
            failed++;
        }

        const split = text.split(new RegExp(pattern, flags));
        let gotParts = "";
        for (let i = 0; i < split.length; i++) {
            gotParts += (i > 0 ? "\u0001" : "") + split[i];
        }

        if (gotParts != parts) {
            console.log("split /" + pattern + "/" + flags, "on", JSON.stringify(text), "gave", JSON.stringify(gotParts), "not", JSON.stringify(parts));
            failed++;
        }
    }

    assert(failed == 0, "the engine and Node differ");

    // a long text: nothing is called for each character, and what a match may come back to is not the program's stack
    let long = "";
    for (let i = 0; i < 20000; i++) long += "ab";
    assert(/^(?:ab)*$/.test(long));
    assert(/^(a|b)*$/.test(long));
    assert(!/^(?:ab)*c/.test(long));
    assert(/^[ab]*?b$/.test(long));
    assert(/(?:a|b)+$/.exec(long)![0].length == 40000);
    assert(long.replace(/a/g, "").length == 20000);

    // the patterns of a loop: more of them than a thread keeps ready
    let total = 0;
    for (let round = 0; round < 3; round++) {
        for (let k = 0; k < 40; k++) {
            if (new RegExp("^x" + k + "$").test("x" + k)) total++;
            if (new RegExp("^x" + k + "$").test("x" + (k + 1))) total += 1000;
        }
    }

    assert(total == 120);
    console.log("ALL DONE");
}

main();
