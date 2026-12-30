// websocket server: scripts/websocket_test_server.py, for its plain HTTP paths

function url(path: string): string {
    return process.getEnv("TSLANG_TEST_WEBSOCKET").replace("ws:", "http:") + "/http/" + path;
}

function main() {
    // each fetch is on its own: a cookie one is given is not sent by the next
    assert(fetch(url("set-cookie")).text() == "GET none ", "no cookie yet");
    assert(fetch(url("set-cookie")).text() == "GET none ", "the cookie of the fetch before");
    assert(fetch(url("redirect")).text() == "GET none ", "the cookie of a redirect");
    assert(fetch(url("echo")).text() == "GET none ", "a cookie from any of them");

    // but the program's own is
    const own = fetch(url("echo"), { headers: [["Cookie", "mine=1"]] });
    assert(own.text() == "GET mine=1 ", "the program's cookie");

    // a connection the server closes though it said it would keep it: the next request must not go there
    for (let i = 0; i < 50; i++) {
        assert(fetch(url("stale")).text() == "GET none ", "GET");
        const posted = fetch(url("stale"), { method: "POST", body: `n${i}` });
        assert(posted.text() == `POST none n${i}`, "POST");
        if (i % 3 == 0) sleep(i % 10);
    }

    console.log("ALL DONE");
}
