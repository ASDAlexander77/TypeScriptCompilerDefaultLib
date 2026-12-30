// websocket server: scripts/websocket_test_server.py, for its plain HTTP paths

function url(path: string): string {
    return process.getEnv("TSLANG_TEST_WEBSOCKET").replace("ws:", "http:") + "/http/" + path;
}

function responses() {
    // zeros and all
    const response = fetch(url("bytes"));
    const bytes = response.bytes();
    assert(bytes.length == 256000, "every byte");
    let same = true;
    for (let i = 0; i < bytes.length; i++) {
        if (bytes[i] != i % 256) same = false;
    }

    assert(same, "each as the server sent it");
    // a string ends at its first 0, which is the first byte here
    assert(response.text().length == 0, "text() ends at a 0");

    // a copy: the response keeps its own
    bytes[1] = 77;
    assert(response.bytes()[1] == 1, "bytes() gives a copy");

    assert(fetch(url("echo-body")).bytes().length == 0, "an empty body");
    assert(fetch(url("to-end")).text() == "GET none ", "a body without a length");

    // the length of a body that does not come
    const head = fetch(url("echo"), { method: "HEAD" });
    assert(head.ok, "HEAD");
    assert(head.headers.get("content-length") == "10", "its headers");
    assert(head.bytes().length == 0, "HEAD has no body");

    const made = new Response(404, new Headers(), "[1,2]");
    assert(!made.ok, "made by the program");
    assert(made.bytes().length == 5, "a text's bytes");
    assert(made.json().length == 2, "json");
}

function requests() {
    const data = new Uint8Array([0, 1, 0, 255, 13, 10, 0]);
    const all = fetch(url("echo-body"), { method: "POST" }, data).bytes();
    assert(all.length == 7, "all of the bytes");
    assert(all[0] == 0 && all[1] == 1 && all[3] == 255 && all[4] == 13 && all[6] == 0, "the bytes sent");

    const part = fetch(url("echo-body"), { method: "PUT" }, data.subarray(3, 5)).bytes();
    assert(part.length == 2 && part[0] == 255 && part[1] == 13, "a subarray");

    const none = fetch(url("echo-body"), { method: "POST" }, new Uint8Array(0));
    assert(none.ok && none.bytes().length == 0, "no bytes");

    const text = fetch(url("echo-body"), { method: "POST", body: "h\u20ac" });
    assert(text.text() == "h\u20ac", "a text, as UTF-8");

    let refused = false;
    try {
        fetch(url("echo-body"), { method: "POST", body: "text" }, data);
    } catch (e: TypeError) {
        refused = true;
    }

    assert(refused, "two bodies");
}

function headerError(name: string, value: string): boolean {
    try {
        fetch(url("x-headers"), { headers: [[name, value]] });
    } catch (e: TypeError) {
        return true;
    }

    return false;
}

function headers() {
    const sent = fetch(url("x-headers"), { headers: [["X-One", "1"], ["X-Two", "2"]] });
    assert(sent.text() == "x-one=1;x-two=2", "headers");

    assert(headerError("X-One", "1\r\nX-Injected: yes"), "CR LF in a value");
    assert(headerError("X-One", "1\nX-Injected: yes"), "LF in a value");
    assert(headerError("X-One: 1\r\nX-Injected", "yes"), "CR LF in a name");

    let refused = false;
    try {
        fetch(url("x-headers"), { method: "GET / HTTP/1.1\r\nX-Injected: yes\r\n\r\nGET" });
    } catch (e: TypeError) {
        refused = true;
    }

    assert(refused, "CR LF in the method");

    // an address with one is refused or escaped, by the platform
    let answer = "";
    try {
        answer = fetch(url("x-headers?a HTTP/1.1\r\nX-Injected: yes\r\nX-Rest: ")).text();
    } catch (e: Error) {
    }

    assert(!answer.includes("x-injected"), "CR LF in the address");
}

function fails(path: string): boolean {
    try {
        fetch(url(path));
    } catch (e: Error) {
        return e.message.startsWith("fetch failed with error ");
    }

    return false;
}

function cutOff() {
    assert(fails("cut"), "a body shorter than its length");
    assert(fails("cut-chunked"), "a chunked body without its end");
}

function main() {
    responses();
    requests();
    headers();
    cutOff();

    console.log("ALL DONE");
}
