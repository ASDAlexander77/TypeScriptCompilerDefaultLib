#ifndef TSLANG_STOP_H
#define TSLANG_STOP_H

// process.untilStopped (stop.cpp), for what waits. All of these are about the thread that runs it: on any other one, and
// without it, no wait is any different.

// a stop is to be told of, and has not been yet: the wait must look for one now and then
bool stop_watched();
// it has come
bool stop_pending();
// it has come, and is told of by this
bool stop_take();
// How long to wait before the next look, of `milliseconds` that are left; negative is for ever, in both.
int stop_slice(int milliseconds);
// not to be told of for now: a handler of http.Server runs
void stop_hold(bool holds);
// which signal it was; 0 on Windows
int stop_signal();

#endif
