#!/bin/bash
# Runs every test in ./tests, release and debug, compiled and under the JIT.
#   ./tests.sh        the compiler's default memory model (gc)
#   ./tests.sh rc     -mm=rc, against the default library built for it; also TSLANG_MM=rc
# A test whose first line starts with "// gc only" is skipped under any other model, and one whose
# first line starts with "// not own" under -mm=own, and one whose first line starts with "// not rc"
# under -mm=rc.
# One whose first line starts with "// windows only" is skipped here, and runs in tests.ps1.
# One whose first line starts with "// websocket server" talks to scripts/websocket_test_server.py, which
# this starts; without python3 it is skipped.
#   TSLANG_TEST_JOBS=4 ./tests.sh    how many tests run at the same time (default: one per hardware
#                                    thread, at most 12). 1 runs them one after another.
MODEL="${1:-$TSLANG_MM}"
SRC="."

JOBS="$TSLANG_TEST_JOBS"
if ! [ "$JOBS" -ge 1 ] 2>/dev/null; then
    JOBS=$(nproc)
    if [ "$JOBS" -gt 12 ]; then
        JOBS=12
    fi
fi

# The library paths the environment gives when the script starts. One it does not give is worked
# out again for each pass, release or debug: exported once by the first pass, it made every later
# one link the release libraries.
GIVEN_GC_LIB_PATH="$GC_LIB_PATH"
GIVEN_LLVM_LIB_PATH="$LLVM_LIB_PATH"
GIVEN_TSLANG_LIB_PATH="$TSLANG_LIB_PATH"

function test_script() {
    config="$1"
    mode="$2"
    fileName="$3"

    BUILD="debug"
    BUILD1="Debug"
    LLVM_BUILD="Debug"
    ARCH="x64"
    DBG="--di --opt_level=0"
    OPTIONS="--nowarn"
    TOOL="tslang"

    test="$fileName"
    if [ "$config" == "release" ]; then
        BUILD="release"
        BUILD1="release"
        LLVM_BUILD="Release"
        DBG=""
        OPTIONS="--opt --opt_level=3"
    fi

    if [ -n "$MODEL" ]; then
        OPTIONS="$OPTIONS -mm=$MODEL"
    fi

    OUTPUT="."

    if [ -z "$TOOL_PATH" ]; then
        BUILD_PATH="../TypeScriptCompiler/__build"
        TOOL_PATH="../TypeScriptCompiler/__build/$TOOL/ninja/$BUILD/bin"
        #DEFAULTLIB_BUILD_PATH="../TypeScriptCompilerDefaultLib/__build"
    else
        BUILD_PATH="$TOOL_PATH"
    fi

    # Compiled default lib is staged under ./__build/defaultlib/{dll,lib}/<target>/<mode>/<model>
    # relative to the DefaultLib repo root (the tests working directory).
    DEFAULTLIB_BUILD_PATH="./__build"

    export GC_LIB_PATH="${GIVEN_GC_LIB_PATH:-$BUILD_PATH/gc/ninja/$BUILD}"
    export LLVM_LIB_PATH="${GIVEN_LLVM_LIB_PATH:-$BUILD_PATH/llvm/ninja/$BUILD/lib}"
    export TSLANG_LIB_PATH="${GIVEN_TSLANG_LIB_PATH:-$BUILD_PATH/$TOOL/ninja/$BUILD/lib}"
    export DEFAULT_LIB_PATH="${DEFAULT_LIB_PATH:-$DEFAULTLIB_BUILD_PATH}"

    # The runtime sits next to the compiler where CI stages them together; the compiler's own
    # build puts it in lib/.
    RUNTIME="$TOOL_PATH/libTypeScriptRuntime.so"
    if [ ! -f "$RUNTIME" ]; then
        RUNTIME="$TSLANG_LIB_PATH/libTypeScriptRuntime.so"
    fi

    # tests/<name>.stdin, when there is one, is the test's standard input (console.readLine);
    # otherwise the test reads an empty one, never the terminal.
    stdin_file="$SRC/tests/$test.stdin"
    if [ ! -f "$stdin_file" ]; then
        stdin_file=/dev/null
    fi

    if [ "$mode" == "compile" ]; then
        # apt install ninja-build libcurl4-openssl-dev (curl's headers, for the library's build; libcurl
        # itself is loaded by the program on its first fetch)
        compile_output=$( "$TOOL_PATH/$TOOL" $DBG $OPTIONS --shared-libs="$RUNTIME" --emit=exe "$SRC/tests/$test.ts" 2>&1 )
        compile_code=$?

        if [ $compile_code -ne 0 ]; then
            echo -e "\e[31mCompile Error\e[0m"
            echo "Output: $compile_output"
            return 1
        fi

        run_output=$( "$SRC/tests/$test" 2>&1 < "$stdin_file" )
        run_code=$?
    fi

    if [ "$mode" == "jit" ]; then
        run_output=$( "$TOOL_PATH/$TOOL" $DBG $OPTIONS --shared-libs="$RUNTIME" --emit=jit "$SRC/tests/$test.ts" 2>&1 < "$stdin_file" )
        run_code=$?
    fi

    if [[ "$run_output" == *"Error"* ]]; then
        return 1
    fi

    # A test ends by printing "ALL DONE", as tests.ps1 also asks: a run that never got that far -
    # the compiler missing, a crash - says nothing with "Error" in it and would pass otherwise.
    if [[ "$run_output" != *"ALL DONE"* ]]; then
        echo -e "\e[31mRun Error (no 'ALL DONE' marker)\e[0m"
        echo "Output: $run_output"
        # The exit code tells a crash (128 + the signal: 139 a segfault, 134 an abort) from a run that ended on its
        # own. A crash as the process exits leaves no output at all: stdout to a pipe is flushed only at exit.
        # (array_class_splice.ts -mm=rc debug/jit, release run of 2026-11-26: twice on ubuntu-22.04/24.04, never
        # reproduced in ~700 runs of the same package.) Run it once more under gdb for a backtrace; the test
        # stays failed either way.
        echo "Exit code: $run_code"
        if [ $run_code -gt 128 ] && command -v gdb > /dev/null; then
            if [ "$mode" == "jit" ]; then
                rerun=( "$TOOL_PATH/$TOOL" $DBG $OPTIONS --shared-libs="$RUNTIME" --emit=jit "$SRC/tests/$test.ts" )
            else
                rerun=( "$SRC/tests/$test" )
            fi
            echo "Again under gdb:"
            timeout 300 gdb -q -batch -ex "set pagination off" -ex run -ex "thread apply all bt 30" \
                --args "${rerun[@]}" < "$stdin_file" 2>&1 | tail -n 120
        fi
        return 1
    fi

    return 0
}

failed_tests=()

# A test that needs the collector says so on its first line ("// gc only: WeakRef ..."): under
# rc, none or own the compiler rejects the collector's API, so it cannot pass there.
function gc_only() {
    head -n 1 "$1" | grep -q '^// gc only'
}

# A test of what -mm=own refuses by design says so on its first line ("// not own: ..."), e.g. a
# Map of `any`: under own an object goes into a Map or Set as Shared<T>.
function not_own() {
    head -n 1 "$1" | grep -q '^// not own'
}

# A test of what -mm=rc does not have says so on its first line ("// not rc: ..."), e.g. WeakRef,
# which the compiler gives under gc, own and none.
function not_rc() {
    head -n 1 "$1" | grep -q '^// not rc'
}

# A test that calls what only Windows provides says so on its first line ("// windows only: ...").
function windows_only() {
    head -n 1 "$1" | grep -q '^// windows only'
}

# A test that needs scripts/websocket_test_server.py says so on its first line ("// websocket server: ...").
function needs_websocket_server() {
    head -n 1 "$1" | grep -q '^// websocket server'
}

# Starts that server; where it listens goes to the tests as TSLANG_TEST_WEBSOCKET, empty when it did not start
# (no python3). It is stopped when this script ends.
function start_websocket_server() {
    export TSLANG_TEST_WEBSOCKET=""
    command -v python3 > /dev/null || return
    port_dir=$(mktemp -d)
    python3 "$SRC/scripts/websocket_test_server.py" "$port_dir/port" &
    server=$!
    # not a job of this shell: `wait` in tests() is for the tests
    disown "$server"
    trap 'kill "$server" 2> /dev/null' EXIT
    for _ in $(seq 100); do
        if [ -f "$port_dir/port" ]; then
            TSLANG_TEST_WEBSOCKET="ws://127.0.0.1:$(cat "$port_dir/port")"
            break
        fi
        kill -0 "$server" 2> /dev/null || break
        sleep 0.1
    done
    rm -rf "$port_dir"
}

# Why a test does not run in this run of the script, or nothing when it does.
function skip_reason() {
    if [ -n "$MODEL" ] && [ "$MODEL" != "gc" ] && gc_only "$1"; then
        echo "gc only"
    elif [ "$MODEL" = "own" ] && not_own "$1"; then
        echo "not own"
    elif [ "$MODEL" = "rc" ] && not_rc "$1"; then
        echo "not rc"
    elif windows_only "$1"; then
        echo "windows only"
    elif [ -z "$TSLANG_TEST_WEBSOCKET" ] && needs_websocket_server "$1"; then
        echo "no websocket server: needs python3"
    fi
}

# Runs one test in a background shell. Its lines are printed at once, so that those of tests that run
# at the same time do not mix; that it passed is left as a file, as a variable set here would be lost.
function run_one() {
    name="$(basename "$3")"
    start=$(date +%s.%N)
    messages=$(test_script "$1" "$2" "${name%.ts}")
    result=$?
    end=$(date +%s.%N)
    runtime=$(awk -v a="$end" -v b="$start" 'BEGIN { printf "%.2f", a-b }' </dev/null)

    if [ $result -eq 0 ]; then
        touch "$4/$name.passed"
        verdict="\e[32mPassed\e[0m"
    else
        verdict="\e[31mFailed\e[0m"
    fi

    printf "%-40s  $verdict    %s sec\n%s" "$name" "$runtime" "${messages:+$messages
}"
}

function tests() {
    config="$1"
    mode="$2"
    echo "Testing... $config, $mode, $JOBS at a time"

    count=$(find ./tests -name "*.ts" | wc -l)
    done_count=0
    success=0
    skipped=0
    results=$(mktemp -d)
    to_run=()

    for file in ./tests/*.ts; do
        reason=$(skip_reason "$file")
        if [ -n "$reason" ]; then
            done_count=$((done_count + 1))
            skipped=$((skipped + 1))
            printf "%d/%d %-40s  \e[33mSkipped\e[0m   (%s)\n" "$done_count" "$count" "$(basename "$file")" "$reason"
        else
            to_run+=("$file")
        fi
    done

    # Each test has files of its own (tests/<name>*), so those of one pass run side by side. The passes do
    # not: release and debug write the same tests/<name>, and fs.ts works in one folder, __fs_test.
    running=0
    for file in "${to_run[@]}"; do
        if [ $running -ge "$JOBS" ]; then
            wait -n
            running=$((running - 1))
        fi

        run_one "$config" "$mode" "$file" "$results" &
        running=$((running + 1))
    done
    wait

    # A test counts as passed only when it said so: one whose shell died has no .passed file.
    for file in "${to_run[@]}"; do
        testName="$(basename "$file")"
        if [ -f "$results/$testName.passed" ]; then
            success=$((success + 1))
        else
            failed_tests+=("$config/$mode: $testName")
        fi
    done
    rm -rf "$results"

    find "$SRC/tests" -not -name "*.ts" -not -name "*.stdin" -type f -delete
    echo "Finished $config, $mode : $success/$count passed, $skipped skipped"
}

if [ -n "$MODEL" ]; then
    echo "Memory model: $MODEL"
fi

start_websocket_server

# TSLANG_TEST_CONFIG=release (or debug): that half alone, as the compiler's pull requests run it
for config in ${TSLANG_TEST_CONFIG:-release debug}; do
    tests "$config" "compile"
    tests "$config" "jit"
done

if [ ${#failed_tests[@]} -gt 0 ]; then
    echo -e "\e[31mDone. ${#failed_tests[@]} test(s) failed:\e[0m"
    for t in "${failed_tests[@]}"; do
        echo -e "\e[31m  - $t\e[0m"
    done
    exit 1
fi

echo -e "\e[32mDone. All tests passed.\e[0m"
exit 0
