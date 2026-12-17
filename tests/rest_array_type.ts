// not own
// a rest parameter typed Array<T> is a T[] (#1705)

function count(...xs: Array<number>) {
    return xs.length;
}

const pipe = (x: number, ...fs: Array<(n: number) => number>) => fs.reduce((v, f) => f(v), x);

class Log {
    lines: string[] = [];

    add(...texts: Array<string>) {
        for (const text of texts) this.lines.push(text);
        return this;
    }
}

assert(count(1, 2, 3) == 3 && count() == 0, "a function");
assert(pipe(9, Math.sqrt, n => n + 1) == 4, "functions");
assert(new Log().add("a", "b").add().lines.join() == "a,b", "a method");
const given = [1, 2];
assert(count(...given) == 2, "a spread");
print("ALL DONE");
