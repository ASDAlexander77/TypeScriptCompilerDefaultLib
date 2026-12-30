// windows only, websocket server: counts the handles of the process

@stdcall declare function GetCurrentProcess(): Opaque;
@stdcall declare function GetProcessHandleCount(process: Opaque, count: Reference<int>): int;

function handles(): int {
    let count: int = 0;
    GetProcessHandleCount(GetCurrentProcess(), Ref(count));
    return count;
}

function main() {
    const url = process.getEnv("TSLANG_TEST_WEBSOCKET").replace("ws:", "http:") + "/http/echo";

    // what the first requests leave is WinHTTP's own, once for the process
    for (let i = 0; i < 20; i++) fetch(url);
    const before = handles();
    for (let i = 0; i < 200; i++) fetch(url);
    const grown = handles() - before;
    // it was nearly one for each request
    assert(grown < 50, "fetch leaves handles behind");

    console.log("ALL DONE");
}
