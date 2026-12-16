// String.split's limit, and the empty pieces at the ends (TypeScriptCompiler#1606)
function main() {
    assert("a-b-c".split("-", 2).join() == "a,b", "two");
    assert("a-b-c".split("-", 1).join() == "a", "one");
    assert("a-b-c".split("-", 5).join() == "a,b,c", "more than there are");
    assert("a-b-c".split("-", 0).length == 0, "none");
    assert("a-b-c".split("-", -1).length == 3, "a negative limit is none");
    assert("abc".split("", 2).join() == "a,b", "characters");
    assert("a,".split(",").length == 2 && "a,".split(",")[1] == "", "an empty piece last");
    assert(",".split(",").length == 2 && "".split(",").length == 1 && "".split("").length == 0, "empty pieces");
    print('ALL DONE');
}
