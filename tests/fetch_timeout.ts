// websocket server: scripts/websocket_test_server.py, for its plain HTTP paths

function url(path: string): string {
    return process.getEnv("TSLANG_TEST_WEBSOCKET").replace("ws:", "http:") + "/http/" + path;
}

// whether the time runs out, and about when it should
function timesOut(path: string, timeout: number): boolean {
    const start = performance.now();
    try {
        fetch(url(path), { timeout: timeout });
    } catch (e: Error) {
        const took = performance.now() - start;
        // the server goes on for 3 seconds and more
        return e.message == "fetch timed out" && took >= timeout - 50 && took < 2500;
    }

    return false;
}

function outOfRange(timeout: number): boolean {
    try {
        fetch(url("echo"), { timeout: timeout });
    } catch (e: RangeError) {
        return true;
    }

    return false;
}

function main() {
    assert(timesOut("idle?4", 300), "no answer");
    // each byte comes in time, all of them do not
    assert(timesOut("trickle", 700), "a slow body");
    // a body that never lets the client wait
    assert(timesOut("flood", 300), "a fast body without an end");
    // 0.4 seconds to the redirect, 0.4 more after it
    assert(timesOut("slow-redirect", 600), "redirects count too");

    assert(fetch(url("idle?0.2"), { timeout: 20000 }).ok, "in time");
    assert(fetch(url("slow-redirect"), { timeout: 20000 }).ok, "a redirect in time");
    assert(fetch(url("trickle"), { timeout: 20000 }).bytes().length == 30, "a slow body in time");
    // more than an int holds
    assert(fetch(url("echo"), { timeout: 1e12 }).ok, "a long timeout");

    assert(outOfRange(0), "0");
    assert(outOfRange(-1), "less than 0");
    assert(outOfRange(NaN), "NaN");

    console.log("ALL DONE");
}
