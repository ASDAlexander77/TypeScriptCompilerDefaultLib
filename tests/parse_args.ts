// process.parseArgs: options with their defaults, filled in from the command line.
function shown(args: string[]) {
    try {
        const { values, positionals } = process.parseArgs({
            port: 8080,
            scale: 1.5,
            verbose: false,
            quiet: false,
            color: true,
            outDir: "dist",
            include: <string[]>[],
            small: <u8>1
        }, { p: "port", s: "scale", v: "verbose", q: "quiet", o: "outDir", I: "include" }, args);
        return `${values.port} ${values.scale} ${values.verbose} ${values.quiet} ${values.color} ${values.outDir} ${values.include.join("+")} ${values.small} | ${positionals.join(",")}`;
    } catch (e: Error) {
        return e.message;
    }
}

function check(args: string[], expected: string) {
    const got = shown(args);
    assert(got == expected, `[${args.join(" ")}] gave [${got}], not [${expected}]`);
}

function names() {
    const { values } = process.parseArgs({ useHTTPProxy: false, a1B: 0, "dry-run": false, snake_case: "", X: false, noCache: false },
        {}, ["--use-http-proxy", "--a1-b", "2", "--dry-run", "--snake_case", "s", "--x", "--no-cache"]);
    assert(values.useHTTPProxy, "--use-http-proxy");
    assert(values.a1B == 2, "--a1-b");
    assert(values["dry-run"], "--dry-run");
    assert(values.snake_case == "s", "--snake_case");
    assert(values.X, "--x");
    assert(values.noCache, "--no-cache is an option of its own here");
}

function main() {
    const none = "8080 1.5 false false true dist  1 | ";
    check([], none);

    // the ways to give a value
    check(["--port", "9"], "9 1.5 false false true dist  1 | ");
    check(["--port=9"], "9 1.5 false false true dist  1 | ");
    check(["-p", "9"], "9 1.5 false false true dist  1 | ");
    check(["-p9"], "9 1.5 false false true dist  1 | ");
    check(["-p=9"], "9 1.5 false false true dist  1 | ");
    check(["--out-dir=a=b"], "8080 1.5 false false true a=b  1 | ");
    check(["--out-dir="], "8080 1.5 false false true   1 | ");
    check(["--out-dir", ""], "8080 1.5 false false true   1 | ");
    check(["-o", "my dir é"], "8080 1.5 false false true my dir é  1 | ");
    check(["--scale", "-2.25", "--port", "-1"], "-1 -2.25 false false true dist  1 | ");
    check(["--scale", "1e3", "--port", "0x10"], "16 1000 false false true dist  1 | ");
    check(["--scale", "2"], "8080 2 false false true dist  1 | ");

    // switches
    check(["--verbose"], "8080 1.5 true false true dist  1 | ");
    check(["-vq"], "8080 1.5 true true true dist  1 | ");
    check(["-vqp9", "a"], "9 1.5 true true true dist  1 | a");
    check(["-vp", "9"], "9 1.5 true false true dist  1 | ");
    check(["--no-color"], "8080 1.5 false false false dist  1 | ");
    check(["--verbose", "--no-verbose"], none);

    // the last, and all of a list
    check(["--port", "1", "--port", "2"], "2 1.5 false false true dist  1 | ");
    check(["--include", "a", "-I", "b", "-Ic", "--include=-d"], "8080 1.5 false false true dist a+b+c+-d 1 | ");

    // what is no option
    check(["a", "--port", "9", "b"], "9 1.5 false false true dist  1 | a,b");
    check(["-v", "--", "-q", "--", "--port"], "8080 1.5 true false true dist  1 | -q,--,--port");
    check(["-", "", "--out-dir", "-"], "8080 1.5 false false true -  1 | -,");

    // mistakes
    check(["--prot", "1"], "Unknown option '--prot'");
    check(["--prot=1"], "Unknown option '--prot'");
    check(["--outDir", "a"], "Unknown option '--outDir'");
    check(["-x"], "Unknown option '-x'");
    check(["-vx"], "Unknown option '-x'");
    check(["-5"], "Unknown option '-5'");
    check(["--=1"], "Unknown option '--'");
    check(["--no-port"], "Unknown option '--no-port'");
    check(["--port"], "Option '--port' needs a value");
    check(["-p"], "Option '-p' needs a value");
    check(["--out-dir", "--verbose"], "Option '--out-dir' needs a value; if '--verbose' is it, write --out-dir=--verbose");
    check(["-o", "-v"], "Option '-o' needs a value; if '-v' is it, write -o=-v");
    check(["--port", "-v"], "Option '--port' needs a value; if '-v' is it, write --port=-v");
    check(["--out-dir=--verbose"], "8080 1.5 false false true --verbose  1 | ");
    check(["-o=-v"], "8080 1.5 false false true -v  1 | ");
    check(["--verbose=true"], "Option '--verbose' takes no value");
    check(["--no-color=1"], "Option '--no-color' takes no value");
    check(["-v=1"], "Option '-v' takes no value");
    for (const bad of ["abc", "", " ", " 9", "9 ", "1x", "NaN", "Infinity"]) {
        check(["--port=" + bad], `Option '--port' needs a number, not '${bad}'`);
        check(["--scale=" + bad], `Option '--scale' needs a number, not '${bad}'`);
    }

    check(["--port", "1.5"], "Option '--port' needs a whole number, not '1.5'");
    check(["--port", "3000000000"], "Option '--port' is out of range: '3000000000'");
    check(["--port", "1e300"], "Option '--port' is out of range: '1e300'");
    check(["--small", "255"], "8080 1.5 false false true dist  255 | ");
    check(["--small", "256"], "Option '--small' is out of range: '256'");
    check(["--small", "-1"], "Option '--small' is out of range: '-1'");

    names();

    // the program's own arguments, without its name; no letters
    const own = process.parseArgs({ port: 1 });
    assert(own.values.port + 1 == 2, "the default, a number");
    assert(own.positionals.length == process.argv().length - 1, "the program is no argument");

    console.log("ALL DONE");
}
