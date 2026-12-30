// windows only, websocket server: counts the handles of the process

@stdcall declare function GetCurrentProcess(): Opaque;
@stdcall declare function GetProcessHandleCount(process: Opaque, count: Reference<int>): int;

function handles(): int {
    let count: int = 0;
    GetProcessHandleCount(GetCurrentProcess(), Ref(count));
    return count;
}

function main() {
    const server = process.getEnv("TSLANG_TEST_WEBSOCKET").replace("ws:", "http:");
    const url = server + "/http/echo";

    // what the first requests leave is WinHTTP's own, once for the process
    for (let i = 0; i < 20; i++) fetch(url);
    const before = handles();
    for (let i = 0; i < 200; i++) fetch(url);
    const grown = handles() - before;
    // it was nearly one for each request
    assert(grown < 50, "fetch leaves handles behind");

    // one that runs out of time is dropped while WinHTTP is still at it
    let late = 0;
    const beforeLate = handles();
    for (let i = 0; i < 100; i++) {
        try {
            fetch(server + "/http/idle?0.5", { timeout: 10 });
        } catch (e: Error) {
            if (e.message == "fetch timed out") late++;
        }
    }

    assert(late == 100, "each runs out of time");
    // the last of them end on WinHTTP's threads
    for (let i = 0; i < 100 && handles() - beforeLate >= 50; i++) sleep(100);
    assert(handles() - beforeLate < 50, "a fetch that timed out leaves handles behind");

    console.log("ALL DONE");
}
