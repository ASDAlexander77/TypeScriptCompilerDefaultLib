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

    // by name (TypeScriptCompiler#1654)
    const d = /(?<year>\d+)-(?<month>\d+)/.exec("on 2026-12");
    assert(d !== null);
    if (d !== null) {
        const g = d.groups;
        assert(g !== undefined);
        if (g !== undefined) {
            assert(g["year"] == "2026" && g.month == "12" && g["day"] === undefined);
            let names = "";
            for (const k in g) names += k + ",";
            assert(names == "year,month,");
        }
    }

    const plain = /(a)/.exec("a");
    assert(plain !== null && plain.groups === undefined);
    const skipped = /(a)(?:b)[(](?<last>c)/.exec("ab(c");
    if (skipped !== null) {
        const g = skipped.groups;
        assert(g !== undefined && g["last"] == "c");
    }

    print("ALL DONE");
}

main();
