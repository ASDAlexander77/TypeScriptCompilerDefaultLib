// `@nodrops`: a C function that destroys nothing the TypeScript program owns, so -mm=own may lend
// it a borrow (a field, an element) and keep using that borrow after the call. Only for functions
// that never call back into TypeScript; the GC_* ones below can run finalizers and have none.

// IO
// Buffered counterpart of write(), sharing stdio's buffer with print()/puts() so the
// two cannot reorder relative to each other. See src/wrappers/io.cpp.
@nodrops declare function stdio_write(fileNo: int, s: string, count: int);
// console.readLine(): the next line of stdin, its length or -1 at the end of input, then copied out.
// See src/wrappers/io.cpp.
@nodrops declare function stdio_read_line(): int;
@nodrops declare function stdio_line_copy_to(buffer: string, count: int): void;
// Stdio.read / write: bytes as they are, in binary mode for the call. See src/wrappers/io.cpp.
@nodrops declare function stdio_read(buffer: Opaque, count: int): int;
@nodrops declare function stdio_write_bytes(fileNo: int, bytes: Opaque, count: int): int;

// Time (in seconds). Declared with C's result (time_t): a wasm object of this library linked by Emscripten's
// wasm-ld beside its libc had `time` imported returning nothing, a signature mismatch that made the Math static
// constructor trap before main (GitHub #1144 item 2). The wasm hosts (host.mjs) return the time as a BigInt.
@nodrops declare function time(destTime: Reference<long>): long;

// String
@nodrops declare function strtol(str: string, end: Reference<string> | null, base: int): int;
@nodrops declare function strtod(str: string, end: Reference<string> | null): double;
@nodrops declare function strncmp(str: string, other: string, count: index): int;
// a pointer into `str`, not a string of its own: a `string` result from C is copied
@nodrops declare function strstr(str: string, other: string): Opaque;
@nodrops declare function strcoll(str: string, other: string): int;
@nodrops declare function setlocale (category: int, locale: string): Opaque;
@nodrops declare function toupper(c: int): int;
@nodrops declare function tolower(c: int): int;
@nodrops declare function isspace(argument: int): int;

// Random
@nodrops declare function srand(seed: int);

@nodrops declare function rand(): int;

// Math
@nodrops declare function fabs(x: number): number;

@nodrops declare function acos(x: number): number;

@nodrops declare function acosh(x: number): number;

@nodrops declare function asin(x: number): number;

@nodrops declare function asinh(x: number): number;

@nodrops declare function atan(x: number): number;

@nodrops declare function atan2(y: number, x: number): number;

@nodrops declare function atanh(x: number): number;

@nodrops declare function cbrt(x: number): number;

@nodrops declare function ceil(x: number): number;

@nodrops declare function cos(x: number): number;

@nodrops declare function cosh(x: number): number;

@nodrops declare function exp(x: number): number;

@nodrops declare function expm1(x: number): number;

@nodrops declare function floor(x: number): number;

@nodrops declare function log(x: number): number;

@nodrops declare function log10(x: number): number;

@nodrops declare function log1p(x: number): number;

@nodrops declare function log2(x: number): number;

@nodrops declare function min(x: number, y: number): number;

@nodrops declare function max(x: number, y: number): number;

@nodrops declare function pow(x: number, y: number): number;

@nodrops declare function round(x: number): number;

@nodrops declare function sin(x: number): number;

@nodrops declare function sinh(x: number): number;

@nodrops declare function sqrt(x: number): number;

@nodrops declare function tan(x: number): number;

@nodrops declare function tanh(x: number): number;

@nodrops declare function trunc(x: number): number;

// memory
@nodrops declare function memcpy(dest: Opaque, src: Opaque, bytes: index): Opaque;
@nodrops declare function memmove(dest: Opaque, src: Opaque, bytes: index): Opaque;
// wrappers/memory.cpp: memcpy_s on Windows, __memcpy_chk elsewhere - ends the process rather
// than copy more than `destSize` bytes
@nodrops declare function boundedCopy(dest: Opaque, destSize: index, src: Opaque, count: index): void;
@nodrops declare function memcmp(dest: Opaque, src: Opaque, bytes: index): int;

// gc weak references
declare function GC_general_register_disappearing_link(link: Reference<Opaque>, obj: Opaque): int;
declare function GC_unregister_disappearing_link(link: Reference<Opaque>): int;
declare function GC_gcollect(): void;

// datetime

// regex
@nodrops declare function regexp_test(expr: string, flags: string, s: string, position: index, length: index, kind: int): int;
// 0 of a pattern the engine takes, else why not (regex.cpp)
@nodrops declare function regexp_check(expr: string, flags: string): int;
@nodrops declare function regexp_exec(expr: string, flags: string, s: string, position: index, cm: Opaque | null, length: index, kind: int): Opaque | null;
// a RegExp's handle, the compiled program of its pattern, and the matches by it (regex.cpp). Null: there is none, and
// the matches give the source and flags
@nodrops declare function regexp_program(expr: string, flags: string): Opaque | null;
@nodrops declare function regexp_program_test(program: Opaque, s: string, position: index, length: index): int;
@nodrops declare function regexp_program_exec(program: Opaque, s: string, position: index, cm: Opaque | null, length: index): Opaque | null;
@nodrops declare function regexp_program_replace(program: Opaque, everyMatch: int, s: string, replacement: string): Opaque;
@nodrops declare function regexp_match_results_size(cm: Opaque): index;
@nodrops declare function regexp_match_results_prefix_length(cm: Opaque): index;
@nodrops declare function regexp_match_results_suffix_position(cm: Opaque): index;
@nodrops declare function regexp_match_results_sub_match_str_length(cm: Opaque, subIndex: index): index;
@nodrops declare function regexp_match_results_sub_match_matched(cm: Opaque, subIndex: index): int;
@nodrops declare function regexp_match_results_sub_match_str_copy_to(cm: Opaque, subIndex: index, buffer: string, count: index);
@nodrops declare function regexp_match_results_sub_match_position(cm: Opaque, subIndex: index): index;
@nodrops declare function regexp_match_results_sub_match_length(cm: Opaque, subIndex: index): index;
// malloc'ed C strings, given back with regexp_free_string: kept as pointers, not copied
@nodrops declare function regexp_match_results_format(cm: Opaque, replacement: string): Opaque;
@nodrops declare function regexp_replace(expr: string, flags: string, s: string, replacement: string): Opaque;
// form 0 NFC, 1 NFD, 2 NFKC, 3 NFKD (TypeScriptCompiler#1979)
@nodrops declare function string_normalize(s: string, form: int): Opaque;
@nodrops declare function regexp_free_string(s: Opaque): void;
@nodrops declare function regexp_free(cm: Opaque): void;

// thread
@nodrops declare function std_this_thread_sleep_for(milliseconds: u32): void;

// Threads (wrappers/thread.cpp). @cdecl: `entry` reaches C as a function pointer. The new thread calls
// back into TypeScript, but only into the ThreadStart `arg` names, which the Thread keeps until join:
// nothing the caller lends is dropped.
@cdecl @nodrops declare function tslang_thread_spawn(entry: (arg: Opaque) => u32, arg: Opaque): Opaque;
@nodrops declare function tslang_thread_join(handle: Opaque): void;
@nodrops declare function tslang_thread_hardware_concurrency(): u32;
// Atomics.wait / notify: 0 "ok", 1 "not-equal", 2 "timed-out"; notify answers how many it woke
@nodrops declare function tslang_atomics_wait32(address: Reference<s32>, expected: s32, timeoutMs: number): int;
@nodrops declare function tslang_atomics_wait64(address: Reference<s64>, expected: s64, timeoutMs: number): int;
@nodrops declare function tslang_atomics_notify(address: Opaque, count: int): int;

// http. `timeout` is in milliseconds, 0 for none; the error code of a request that ran out of it is -2
@nodrops declare function http_request(method: string, url: string, headers: string, body: Opaque, bodyLength: index, timeout: int): Opaque;
@nodrops declare function http_response_success(r: Opaque): boolean;
@nodrops declare function http_response_error_code(r: Opaque): int;
@nodrops declare function http_response_status(r: Opaque): int;
@nodrops declare function http_response_headers_length(r: Opaque): index;
@nodrops declare function http_response_headers_copy_to(r: Opaque, buffer: string, count: index): void;
@nodrops declare function http_response_body_length(r: Opaque): index;
@nodrops declare function http_response_body_copy_to(r: Opaque, buffer: Opaque, count: index): void;
@nodrops declare function http_response_free(r: Opaque): void;

// WebSocket (wrappers/websocket.h). connect always gives a handle, which tslang_ws_free takes back; it failed
// when tslang_ws_error is not 0. receive: 1 a text, 2 a binary message, 0 closed, 3 no
// message in time, -1 an error. failure: 1 connect timed out, 2 a message longer than maxMessage. Times are in
// milliseconds: of connect 0 is none, of receive -1. The texts: 0 the message, 1 the protocol, 2 the close reason.
@nodrops declare function tslang_ws_connect(url: string, headers: string, timeout: int, maxMessage: int): Opaque;
@nodrops declare function tslang_ws_error(ws: Opaque): int;
@nodrops declare function tslang_ws_failure(ws: Opaque): int;
@nodrops declare function tslang_ws_status(ws: Opaque): int;
@nodrops declare function tslang_ws_close_code(ws: Opaque): int;
@nodrops declare function tslang_ws_text_length(ws: Opaque, which: int): int;
@nodrops declare function tslang_ws_text_copy_to(ws: Opaque, which: int, buffer: Opaque, count: int): void;
@nodrops declare function tslang_ws_send(ws: Opaque, bytes: Opaque, count: int, binary: int): int;
@nodrops declare function tslang_ws_receive(ws: Opaque, timeout: int): int;
@nodrops declare function tslang_ws_close(ws: Opaque, code: int, reason: string, reasonLength: int): void;
@nodrops declare function tslang_ws_free(ws: Opaque): void;

// process and fs (wrappers/os.cpp). A call leaves its text - a file's bytes, an argument, an entry,
// or an error's message - in a per-thread buffer and gives its length, -1 for an error (or for
// "not there": an unset variable, an argument past the last); tslang_os_result_copy_to copies it out.
@nodrops declare function tslang_os_result_length(): int;
@nodrops declare function tslang_os_result_copy_to(buffer: Opaque, count: int): void;
// entry `i` of the last tslang_process_env_count or tslang_fs_read_dir
@nodrops declare function tslang_os_entry(i: int): int;
@nodrops declare function tslang_process_argc(): int;
@nodrops declare function tslang_process_argv(i: int): int;
@nodrops declare function tslang_process_getenv(name: string): int;
@nodrops declare function tslang_process_setenv(name: string, value: string): int;
@nodrops declare function tslang_process_unsetenv(name: string): int;
@nodrops declare function tslang_process_env_count(): int;
@nodrops declare function tslang_process_cwd(): int;
@nodrops declare function tslang_process_chdir(path: string): int;
@nodrops declare function tslang_process_pid(): int;
@nodrops declare function tslang_os_homedir(): int;
@nodrops declare function tslang_os_hostname(): int;
@nodrops declare function tslang_process_platform(): int;
@nodrops declare function tslang_process_exit(code: int): void;
@nodrops declare function tslang_fs_read_file(path: string): int;
@nodrops declare function tslang_fs_write_file(path: string, bytes: Opaque, count: int, append: int): int;
// 1 a file, 2 a directory, 3 something else, -1 an error
@nodrops declare function tslang_fs_stat(path: string, size: Reference<number>, mtimeMs: Reference<number>): int;
@nodrops declare function tslang_fs_read_dir(path: string): int;
@nodrops declare function tslang_fs_mkdir(path: string, recursive: int): int;
@nodrops declare function tslang_fs_mkdtemp(prefix: string): int;
@nodrops declare function tslang_fs_remove(path: string, recursive: int, force: int): int;
@nodrops declare function tslang_fs_rmdir(path: string): int;
@nodrops declare function tslang_fs_rename(from: string, to: string): int;
@nodrops declare function tslang_fs_copy_file(from: string, to: string): int;

// fs.File (wrappers/file.cpp). A handle holds the file, or the message of why it is not open; tslang_file_free ends it.
// -2 is an error, whose message is then the handle's text.
@nodrops declare function tslang_file_open(path: string, flags: string): Opaque;
@nodrops declare function tslang_file_is_open(file: Opaque): int;
// `given`: at `at`, and not at the file's position
@nodrops declare function tslang_file_read(file: Opaque, bytes: Opaque, count: int, given: int, at: number): int;
@nodrops declare function tslang_file_write(file: Opaque, bytes: Opaque, count: int, given: int, at: number): int;
// the length of the line, which is then the handle's text; -1 at the end
@nodrops declare function tslang_file_read_line(file: Opaque): int;
@nodrops declare function tslang_file_position(file: Opaque): number;
@nodrops declare function tslang_file_set_position(file: Opaque, at: number): int;
@nodrops declare function tslang_file_size(file: Opaque): number;
@nodrops declare function tslang_file_truncate(file: Opaque, length: number): int;
@nodrops declare function tslang_file_sync(file: Opaque): int;
@nodrops declare function tslang_file_close(file: Opaque): int;
@nodrops declare function tslang_file_text_length(file: Opaque): int;
@nodrops declare function tslang_file_text_copy_to(file: Opaque, buffer: Opaque, count: int): void;
@nodrops declare function tslang_file_free(file: Opaque): void;

// fs.watch (wrappers/watch.cpp). A handle is one directory; tslang_watch_free ends it.
@nodrops declare function tslang_watch_new(path: string, recursive: int): Opaque;
@nodrops declare function tslang_watch_ignore(watcher: Opaque, name: string): void;
// 0, or -2 for an error, whose message is then the handle's text
@nodrops declare function tslang_watch_start(watcher: Opaque): int;
// how many paths have changed: 0 when the time is up, -2 for an error; a `timeout` below 0 is none
@nodrops declare function tslang_watch_wait(watcher: Opaque, timeout: int): int;
// makes one of the paths the text, or with -1 leaves it as it is: its length
@nodrops declare function tslang_watch_text(watcher: Opaque, entry: int): int;
@nodrops declare function tslang_watch_copy_to(watcher: Opaque, buffer: Opaque, count: int): void;
@nodrops declare function tslang_watch_free(watcher: Opaque): void;

// process.untilStopped (wrappers/stop.cpp), and what waits.
// `fail` is a function that throws the StopError. 1; 0 within another one, -1 when another thread runs one
@nodrops declare function tslang_stop_begin(fail: Opaque): int;
// whether it was stopped
@nodrops declare function tslang_stop_end(): int;
// After each wait, before what it gave is looked at: calls `fail` when a stop has ended it, once only. It is here that the
// error is thrown, as a program without untilStopped has no use for one in each of its waits (it was up to 80 KB larger);
// and by a C function, as under -mm=own only one that is @nodrops leaves alone what the caller has borrowed.
@nodrops declare function tslang_stop_end_wait(): void;
// whether it will, for what has to be freed before
@nodrops declare function tslang_stop_pending(): int;
// whether this thread has to look for that now and then
@nodrops declare function tslang_stop_watched(): int;
@nodrops declare function tslang_stop_requested(): int;
// as Ctrl+C, for the tests
@nodrops declare function tslang_stop_request(): void;

// child_process (wrappers/process.cpp). A handle is one program; tslang_child_free ends it.
@nodrops declare function tslang_child_new(command: string): Opaque;
// `what`: 0 an argument, 1 a variable, "NAME=value", 2 the working directory, 3 no variable but those
@nodrops declare function tslang_child_add(child: Opaque, what: int, text: string): void;
// `count` is -1 for no input; 0, or -1 when the program did not start
@nodrops declare function tslang_child_run(child: Opaque, input: Opaque, count: int, timeout: int, inherit: int): int;
// spawn: `toStderr` is 0 a pipe, 1 this program's, 2 where stdout goes; 0, or -1 when the program did not start
@nodrops declare function tslang_child_start(child: Opaque, inherit: int, toStderr: int, timeout: int): int;
@nodrops declare function tslang_child_pid(child: Opaque): int;
// 0, or -2 when the program does not take it
@nodrops declare function tslang_child_write(child: Opaque, bytes: Opaque, count: int): int;
@nodrops declare function tslang_child_close_input(child: Opaque): void;
// waits for a line, or for anything: its length, -1 for none, -2 for an error; a `timeout` below 0 is none
@nodrops declare function tslang_child_next(child: Opaque, which: int, line: int, timeout: int): int;
// what tslang_child_next gave the length of
@nodrops declare function tslang_child_take(child: Opaque, which: int, line: int, buffer: Opaque, count: int): void;
@nodrops declare function tslang_child_at_end(child: Opaque, which: int): int;
// 1 when it has ended, 0 when the time is up, -2 for an error
@nodrops declare function tslang_child_wait(child: Opaque, timeout: int): int;
// 1 when the signal was sent, 0 when the program has ended, -1 for a name that is none
@nodrops declare function tslang_child_kill(child: Opaque, signal: string): int;
@nodrops declare function tslang_child_close(child: Opaque): void;
@nodrops declare function tslang_child_status(child: Opaque): int;
@nodrops declare function tslang_child_timed_out(child: Opaque): int;
// `which`: 0 stdout, 1 stderr, 2 the name of the signal, 3 the error's message
@nodrops declare function tslang_child_length(child: Opaque, which: int): int;
@nodrops declare function tslang_child_copy_to(child: Opaque, which: int, buffer: Opaque, count: int): void;
@nodrops declare function tslang_child_free(child: Opaque): void;

// crypto (wrappers/crypto.cpp). `state` is an array of 240 bytes; `keyLength` is -1 for a hash without a key.
@nodrops declare function tslang_sha256_start(state: Opaque, key: Opaque, keyLength: int): void;
@nodrops declare function tslang_sha256_update(state: Opaque, data: Opaque, count: int): void;
@nodrops declare function tslang_sha256_finish(state: Opaque, digest: Opaque): void;
// 0, or -1 when the system gives none
@nodrops declare function tslang_random_bytes(buffer: Opaque, count: int): int;
@nodrops declare function tslang_equal_bytes(a: Opaque, b: Opaque, count: int): int;

// http.Server (wrappers/http_server.cpp). `new` always gives a handle; the port is negative when it does not listen: -1 in
// use, -2 not allowed, -3 no such address, -4 anything else.
@nodrops declare function tslang_http_server_new(host: string, port: int, timeout: int, maxBody: int): Opaque;
@nodrops declare function tslang_http_server_port(server: Opaque): int;
// waits for a request, which tslang_http_request_answer frees; null once the server is closed
@nodrops declare function tslang_http_server_next(server: Opaque): Opaque;
@nodrops declare function tslang_http_server_close(server: Opaque): void;
// `which`: 0 the method, 1 the url, 2 the headers, 3 the body
@nodrops declare function tslang_http_request_length(request: Opaque, which: int): int;
@nodrops declare function tslang_http_request_copy_to(request: Opaque, which: int, buffer: Opaque, count: int): void;
@nodrops declare function tslang_http_request_answer(server: Opaque, request: Opaque, status: int, headers: string, body: Opaque, count: int): void;

// console.time and console.count (wrappers/console.cpp): of the program, whichever thread asks
@nodrops declare function tslang_console_timer_start(label: string, now: number): int;
@nodrops declare function tslang_console_timer(label: string, end: int): number;
@nodrops declare function tslang_console_count(label: string): number;
@nodrops declare function tslang_console_count_reset(label: string): int;
// the terminal (wrappers/console.cpp). `stream`: 0 stdin, 1 stdout, 2 stderr
@nodrops declare function tslang_console_is_terminal(stream: int): int;
@nodrops declare function tslang_console_columns(): int;
@nodrops declare function tslang_console_clear(): void;
@nodrops declare function tslang_console_style(style: string, stream: int): int;
// as stdio_read_line
@nodrops declare function tslang_console_read_hidden(): int;
