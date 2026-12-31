// websocket server: a stop ends the wait for a message, and the connection is still good

function nextText(ws: WebSocket) {
    const message = ws.receive();
    return message == null ? "" : message.text();
}

// the second never comes
function waitForTwo(ws: WebSocket, give: (text: string) => void) {
    give(nextText(ws));
    give(nextText(ws));
}

function main() {
    const ws = WebSocket.connect(process.getEnv("TSLANG_TEST_WEBSOCKET") + "/other-test");
    const stopper = Thread.spawn(() => {
        sleep(200);
        tslang_stop_request();
        return 0;
    });
    let got = "";
    const start = performance.now();
    const stopped = process.untilStopped(() => {
        ws.send("first");
        waitForTwo(ws, (text) => { got = text; });
    });
    const took = performance.now() - start;
    stopper.join();
    assert(stopped && took >= 150 && took < 10000, "the wait is ended");
    assert(got == "first", "a message that came before is given");
    assert(ws.isOpen, "still open");
    ws.send("second");
    assert(nextText(ws) == "second", "and in order");
    ws.close();
    console.log("ALL DONE");
}
