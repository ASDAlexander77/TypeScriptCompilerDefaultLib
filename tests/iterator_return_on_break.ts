// not own: an iterator is not closed early under -mm=own, whose return() is limited (the compiler leaves it out there)
// A for...of left early (`break`, `return`) over an iterator typed Iterator<T> calls its return(), as in JavaScript
// (TypeScriptCompiler#1952); one without return() is left as it is.
class Lines implements Iterable<string> {
    closed = 0;
    [Symbol.iterator](): Iterator<string> {
        let i = 0;
        const self = this;
        return {
            next: () => {
                if (i < 3) {
                    i++;
                    return { value: "v" + i, done: false };
                }

                return { value: "", done: true };
            },
            return: () => {
                self.closed++;
                return { value: "", done: true };
            },
        };
    }
}

class Plain implements Iterable<number> {
    [Symbol.iterator](): Iterator<number> {
        let i = 0;
        return {
            next: () => {
                i++;
                return { value: i, done: i > 3 };
            },
        };
    }
}

function firstOf(l: Lines): string {
    for (const x of l) {
        return x;
    }

    return "";
}

function main() {
    const l = new Lines();
    let seen = "";
    for (const x of l) {
        if (x == "v2") break;
        seen += x;
    }

    assert(seen == "v1" && l.closed == 1, "break calls return()");

    for (const x of l) seen += x;
    assert(l.closed == 1, "a loop that runs to its end does not");

    assert(firstOf(l) == "v1" && l.closed == 2, "return calls it");

    let sum = 0;
    for (const x of new Plain()) {
        if (x == 3) break;
        sum += x;
    }

    assert(sum == 3, "an iterator without return()");
    print("ALL DONE");
}
