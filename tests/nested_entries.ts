// not own: entries() of an array of arrays gives each row a second owner
// #2224: entries() of a row inside a loop over the entries() of the rows
function nestedEntries() {
    const grid = [["a", "b"], ["c"]];
    let seen = "";
    for (const [y, row] of grid.entries()) {
        for (const [x, ch] of row.entries()) {
            seen += `${y}${x}${ch};`;
        }
    }

    assert(seen == "00a;01b;10c;", seen);
}

function main() {
    nestedEntries();
    print("ALL DONE");
}
