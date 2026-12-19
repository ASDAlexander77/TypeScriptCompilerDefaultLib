// PromiseSettledResult<T> and PromiseRejectedResult are declared, so the result of Promise.allSettled can be written
// with them (TypeScriptCompiler#1944).
async function ok(v: number) {
    return v;
}

async function main() {
    const s: PromiseSettledResult<number>[] = await Promise.allSettled([ok(1), ok(2)]);
    assert(s.length == 2 && s[0].status == "fulfilled");
    const rejected: PromiseRejectedResult = { status: "rejected", reason: "no" };
    assert(rejected.status == "rejected" && rejected.reason == "no");
    print("ALL DONE");
}
