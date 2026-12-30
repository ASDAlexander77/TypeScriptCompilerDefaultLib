// The match an exec gave stays what it was when the next one is searched: its groups, their number, places and names, and its
// JSON is the array JavaScript has (#253, #254)
function saved() {
    const re = /(?<letter>\w)(\d)(x)?/g;
    const s = "a1 b2x c3";
    const first = re.exec(s)!;
    const second = re.exec(s)!;
    const third = re.exec(s)!;
    assert(re.exec(s) == null, "no more");

    assert(first[0] == "a1" && first[1] == "a" && first[2] == "1" && first[3] == undefined, "the first's groups");
    assert(second[0] == "b2x" && second[1] == "b" && second[2] == "2" && second[3] == "x", "the second's groups");
    assert(third[0] == "c3" && third[1] == "c", "the third's groups");
    assert(first.index == 0 && second.index == 3 && third.index == 7, "where each is");
    assert(first.length == 4 && second.length == 4, "the number of groups");
    assert(first.groups!["letter"] == "a" && third.groups!["letter"] == "c", "by name");
    assert(second.indices[2][0] == 4 && second.indices[2][1] == 5 && second.indices.length == 4, "the places of the groups");

    assert(JSON.stringify(first) == '["a1","a","1",null]', "JSON of a match");
    assert(JSON.stringify("b2".match(/(\w)(\d)/)) == '["b2","b","2"]', "JSON of match()");

    let count = 0;
    for (let i = 0; i < 2000; i++) {
        const one = /(\d+)-(\d+)/.exec("n " + i + "-" + (i + 1));
        const other = /(\d+)/.exec("other 7");
        if (one != null && other != null && one[1] == "" + i && one[2] == "" + (i + 1) && other[1] == "7") count++;
    }

    assert(count == 2000, "two patterns at a time");
}

saved();

console.log("ALL DONE");
