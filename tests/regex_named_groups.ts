// Named groups in a pattern, read by number, and \k (TypeScriptCompiler#1654)
function main() {
    const m = /(?<year>\d+)-(?<month>\d+)/.exec("on 2026-12");
    assert(m != null && m![0] == "2026-12" && m![1] == "2026" && m![2] == "12");

    // among groups with no name, in a class and after an escape
    const n = /(a)(?:b)([(]\()(?<last>c)/.exec("ab((c");
    assert(n != null && n!.length == 4 && n![3] == "c");

    // \k names a group
    assert(/(?<q>['"])x\k<q>/.test("'x'") && !/(?<q>['"])x\k<q>/.test("'x\""));
    assert("2026-12".replace(/(?<y>\d+)-(?<m>\d+)/, "$2/$1") == "12/2026");
    print("ALL DONE");
}

main();
