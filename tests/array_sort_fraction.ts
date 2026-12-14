// A sort's comparison returns a number: its sign orders the two, a fraction included (b - a of 0.3 and
// 0.2 is 0.1, not 0)
class Item {
    constructor(public weight: number) {}

    // sort's default comparison (compiled even when one is given) needs a class's text
    toString() {
        return `${this.weight}`;
    }
}

function byInt(a: int, b: int): int {
    return a - b;
}

function main() {
    const plain = [0.1, 0.3, 0.2];
    plain.sort((a, b) => b - a);
    assert(plain[0] == 0.3 && plain[1] == 0.2 && plain[2] == 0.1, "numbers by b - a");

    // positions sorted by the numbers they point at
    const ds = [0.1, 0.3, 0.2];
    const order: int[] = [0, 1, 2];
    order.sort((a: int, b: int) => ds[b] - ds[a]);
    assert(order[0] == 1 && order[1] == 2 && order[2] == 0, "ints by their numbers");

    const items = [new Item(0.5), new Item(0.25), new Item(0.75)];
    items.sort((a, b) => a.weight - b.weight);
    assert(items[0].weight == 0.25 && items[1].weight == 0.5 && items[2].weight == 0.75, "objects by a field");

    const sorted = [0.5, 0.25, 0.75].toSorted((a, b) => a - b);
    assert(sorted[0] == 0.25 && sorted[2] == 0.75, "toSorted");

    const floats = new Float64Array([0.5, 0.25, 0.75]);
    floats.sort((a, b) => b - a);
    assert(floats[0] == 0.75 && floats[1] == 0.5 && floats[2] == 0.25, "Float64Array");

    // an int comparison still sorts
    const ints: int[] = [3, 1, 2];
    ints.sort(byInt);
    assert(ints[0] == 1 && ints[1] == 2 && ints[2] == 3, "an int function");
    ints.sort((a, b) => b - a);
    assert(ints[0] == 3 && ints[2] == 1, "an int arrow");

    console.log("ALL DONE");
}
