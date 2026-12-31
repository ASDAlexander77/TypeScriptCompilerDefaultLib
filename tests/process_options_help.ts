// process.optionsHelp: the text for --help, of what parseArgs takes

function options() {
    return { port: 8080, useHTTPProxy: false, outDir: "dist", name: "", ratio: 1.5, include: <string[]>[], color: true, help: false };
}

function main() {
    const lines = process.optionsHelp(options(), { port: "where to listen", help: "this text", color: "in colours" },
        { p: "port", h: "help" }).split("\n");
    assert(lines.length == 8, "a line for each");
    assert(lines[0] == "  -p, --port <number>   where to listen (default: 8080)", "a number");
    assert(lines[1] == "      --use-http-proxy", "a switch without a text");
    assert(lines[2] == "      --out-dir <text>  (default: dist)", "a text");
    assert(lines[3] == "      --name <text>", "an empty default is not told");
    assert(lines[4] == "      --ratio <number>  (default: 1.5)", "a fraction");
    assert(lines[5] == "      --include <text>  (may be repeated)", "a list");
    assert(lines[6] == "      --color           in colours (default: on)", "a switch that is on");
    assert(lines[7] == "  -h, --help            this text", "help");

    assert(process.optionsHelp({ a: 1 }, {}) == "      --a <number>  (default: 1)", "no texts and no letters");

    let message = "";
    try {
        process.optionsHelp(options(), { prot: "where to listen" });
    } catch (e: Error) {
        message = e.message;
    }

    assert(message.includes("'prot'"), "a text for what is no option");

    // each name is the one parseArgs takes
    for (const field of ["port", "outDir", "useHTTPProxy", "a", "aB", "ABc", "x_Y", "URL", "toURL2"]) {
        assert(__option_is(field, __option_name(field)), field);
    }

    const { values } = process.parseArgs(options(), { p: "port" }, ["-p", "90", "--use-http-proxy"]);
    assert(values.port == 90 && values.useHTTPProxy, "the same options");
    console.log("ALL DONE");
}
