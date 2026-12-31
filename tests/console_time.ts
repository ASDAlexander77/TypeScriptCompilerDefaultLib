// console.time and console.count. What they print goes to the test's own output: its lines are not looked at here,
// but the text of a time, and what is kept for a label.

function texts() {
    assert(__console_time_text(0) == "0ms", "0");
    assert(__console_time_text(12.3456) == "12.346ms", "three decimals at most");
    assert(__console_time_text(5) == "5ms", "no needless ones");
    assert(__console_time_text(999.5) == "999.5ms", "below a second");
    assert(__console_time_text(1000) == "1.000s", "a second");
    assert(__console_time_text(59999) == "59.999s", "below a minute");
    assert(__console_time_text(62345) == "1:02.345 (m:ss.mmm)", "minutes");
    assert(__console_time_text(119999.9) == "2:00.000 (m:ss.mmm)", "not 1:60");
    assert(__console_time_text(3602345) == "1:00:02.345 (h:mm:ss.mmm)", "hours");
}

function timers() {
    console.time("load");
    const start = tslang_console_timer("load", 0);
    assert(start >= 0, "it runs");
    sleep(30);
    console.timeLog("load", "half", 5, true);
    assert(tslang_console_timer("load", 0) == start, "timeLog does not end it");
    assert(tslang_console_timer_start("load", 1e9) == 0, "it runs already");
    assert(tslang_console_timer("load", 0) == start, "and goes on from its own start");
    console.timeEnd("load");
    assert(tslang_console_timer("load", 0) < 0, "ended");

    console.time();
    assert(tslang_console_timer("default", 0) >= 0, "the label is default");
    console.time("");
    console.timeEnd();
    assert(tslang_console_timer("", 0) >= 0, "an empty label is one of its own");
    console.timeEnd("");
    assert(tslang_console_timer("", 0) < 0 && tslang_console_timer("default", 0) < 0, "both ended");
}

function counts() {
    console.group("words");
    for (const word of ["a", "b", "a", "é"]) {
        console.count(word);
    }

    console.groupEnd();
    assert(tslang_console_count("a") == 3, "each on its own");
    assert(tslang_console_count("b") == 2, "b");
    console.countReset("a");
    assert(tslang_console_count("a") == 1, "from the start");
    assert(tslang_console_count("b") == 3, "the others stay");
    console.count();
    assert(tslang_console_count("default") == 2, "the label is default");
    assert(tslang_console_count_reset("never") == 0, "one that was not counted");
    // a timer and a count of one name are two things
    assert(tslang_console_timer("b", 0) < 0, "no timer");
}

function threads() {
    console.time("both");
    const other = Thread.spawn(() => {
        for (let i = 0; i < 1000; i++) {
            tslang_console_count("shared");
        }

        console.timeEnd("both");
        return 0;
    });
    for (let i = 0; i < 1000; i++) {
        tslang_console_count("shared");
    }

    other.join();
    assert(tslang_console_timer("both", 0) < 0, "ended by the other thread");
    assert(tslang_console_count("shared") == 2001, "none is lost");
}

function main() {
    texts();
    timers();
    counts();
    threads();
    console.log("ALL DONE");
}
