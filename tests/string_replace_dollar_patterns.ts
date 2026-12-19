// replace and replaceAll with a string pattern read `$$`, `$&`, `` $` `` and `$'` in the replacement as JavaScript does
// (TypeScriptCompiler#1947); any other `$` is itself.
function main() {
    assert("x-y".replace("-", "$$") == "x$y");
    assert("x-y".replace("-", "[$&]") == "x[-]y");
    assert("x-y-z".replaceAll("-", "$$") == "x$y$z");
    assert("a.b".replace(".", "$'|$`") == "ab|ab");
    assert("price: 5".replace("5", "$$5.00") == "price: $5.00");
    assert("ab".replaceAll("", "<$&>") == "<>a<>b<>");
    assert("a$b".replace("$", "[$1]") == "a[$1]b");
    assert("no-dollar".replace("-", "_") == "no_dollar");
    print("ALL DONE");
}
