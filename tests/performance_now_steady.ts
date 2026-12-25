// performance.now(): milliseconds since it was first asked, on a clock that only goes forward
// (TypeScriptCompilerDefaultLib#200: it was Date.now, in whole milliseconds)
function main() {
    const first = performance.now();
    assert(first >= 0, "starts at 0 or after");
    assert(first < 1000, "the first call is the start");

    let previous = first;
    let spin = 0;
    for (let i = 0; i < 200000; i++) {
        spin += i % 7;
        if (i % 1000 == 0) {
            const now = performance.now();
            assert(now >= previous, "never goes back");
            previous = now;
        }
    }

    assert(spin > 0, "the loop ran");
    const elapsed = performance.now() - first;
    assert(elapsed >= 0, "time passed, or none");
    assert(elapsed < 60000, "and not a minute of it");

    // a difference is a number like any other
    const text = elapsed.toFixed(3);
    assert(text.length >= 5, "printable with a fraction");

    console.log("ALL DONE");
}
