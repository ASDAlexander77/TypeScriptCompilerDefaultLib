// a `for await` over an AsyncIterable or an AsyncGenerator reads what it gives; the types have an optional return() (#238)
async function* numbers(n: number): AsyncGenerator<number> {
    for (let i = 0; i < n; i++) yield i;
}

async function sum(it: AsyncIterable<number>) {
    let s = 0;
    for await (const x of it) {
        s += x;
    }

    return s;
}

async function main() {
    const s = await sum(numbers(5));
    assert(s == 10, "sum");
    print("ALL DONE");
}
