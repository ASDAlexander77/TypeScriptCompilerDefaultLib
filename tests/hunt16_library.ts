// TypeScriptCompiler#2181, #2187, #2193, #2196: URL and URLSearchParams, the regular expression flag `s` and `flags`, a
// match's `input`, AggregateError
function same(got: string, wanted: string) {
    if (got != wanted) {
        print("got:", got, "wanted:", wanted);
        assert(false, "a text differs");
    }
}

function refused(text: string): boolean {
    try {
        const u = new URL(text);
        print("not refused:", u.href);
        return false;
    } catch (e) {
        return true;
    }
}

function urls() {
    const u = new URL("HTTP://User:pw@Ex.com:80/a/../b/./c?x=1&y=a b#fr ag");
    same(u.href, "http://User:pw@ex.com/b/c?x=1&y=a%20b#fr%20ag");
    same(u.host, "ex.com");
    same(u.port, "");
    same(u.origin, "http://ex.com");
    same(u.username, "User");
    same(u.search, "?x=1&y=a%20b");
    same(new URL("https://ex.com").href, "https://ex.com/");
    same(new URL("mailto:a@b.c").pathname, "a@b.c");

    same(new URL("/y?z", "https://ex.com/a/b/c?old=1").href, "https://ex.com/y?z");
    same(new URL("../up", "https://ex.com/a/b/c?old=1").href, "https://ex.com/a/up");
    same(new URL("?q=2", "https://ex.com/a/b/c?old=1").href, "https://ex.com/a/b/c?q=2");
    same(new URL("//other/p", "https://ex.com/a").href, "https://other/p");

    assert(refused("nope") && refused("http://") && refused("http://h:99999"));
    assert(URL.canParse("http://a") && !URL.canParse("a") && URL.canParse("a", "http://b"));

    const changed = new URL("https://ex.com/p?a=1");
    changed.searchParams.append("b", "x y&z");
    changed.searchParams.set("a", "2");
    changed.pathname = "/q";
    changed.hash = "#t";
    same(changed.href, "https://ex.com/q?a=2&b=x+y%26z#t");
}

function searchParams() {
    const p = new URLSearchParams("?b=2&a=1&a=%20+x&e=&f");
    same(p.get("a") ?? "none", "1");
    same(p.getAll("a").join(), "1,  x");
    assert(p.has("f") && p.has("a", "1") && !p.has("no") && p.get("no") === null);
    assert(p.size == 5, "size");
    p.sort();
    same(p.toString(), "a=1&a=++x&b=2&e=&f=");
    p.delete("a");
    let names = "";
    for (const k of p.keys()) names += k + ";";
    same(names, "b;e;f;");

    const named: { [key: string]: string } = {};
    named["q"] = "a b";
    same(new URLSearchParams(named).toString(), "q=a+b");
    same(new URLSearchParams().toString(), "");

    // (under -mm=own an array of pairs needs a compiler with TypeScriptCompiler#2199)
    if (__MEMORY_MODEL__ != "own") {
        same(new URLSearchParams([["x", "1"], ["x", "2"]]).toString(), "x=1&x=2");
    }
}

function regularExpressions() {
    assert(/a.c/s.test("a\nc") && !/a.c/.test("a\nc"));
    same("x\ny".replace(/.+/s, "z"), "z");
    same(new RegExp("a.b", "s").flags, "s");
    same(/a/gi.flags, "gi");
    assert(/q/s.dotAll && !/q/.dotAll);
    const m = /b+/.exec("abbc")!;
    same(m.input, "abbc");
    assert(m.index == 1, "index");
}

function aggregateErrors() {
    const e = new AggregateError([new Error("a"), new Error("b")], "many");
    same(e.message, "many");
    assert(e.errors.length == 2, "errors");
}

function main() {
    urls();
    searchParams();
    regularExpressions();
    aggregateErrors();
    print("ALL DONE");
}
