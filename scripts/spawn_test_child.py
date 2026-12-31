# The program the spawn_sync tests run: python spawn_test_child.py <what to do> [arguments].
import os
import subprocess
import sys
import time

out = sys.stdout.buffer
err = sys.stderr.buffer
what = sys.argv[1]
rest = sys.argv[2:]

if what == "args":
    # each argument on a line, in brackets
    out.write("".join("[" + a + "]\n" for a in rest).encode("utf-8", "surrogateescape"))
elif what == "exit":
    out.write(b"out")
    err.write(b"err")
    out.flush()
    err.flush()
    os._exit(int(rest[0]))
elif what == "cat":
    while True:
        chunk = sys.stdin.buffer.read1(65536)
        if not chunk:
            break
        out.write(chunk)
        out.flush()
elif what == "flood":
    # much on both, by turns
    for _ in range(int(rest[0])):
        out.write(b"o" * 1024)
        err.write(b"e" * 1024)
elif what == "cwd":
    out.write(os.path.basename(os.getcwd()).encode())
elif what == "env":
    out.write(os.environ.get(rest[0], "(none)").encode("utf-8", "surrogateescape"))
elif what == "sleep":
    out.write(b"before")
    out.flush()
    time.sleep(float(rest[0]))
    out.write(b"after")
elif what == "closed":
    # closes its output and goes on
    out.write(b"bye")
    out.flush()
    os.close(1)
    os.close(2)
    time.sleep(float(rest[0]))
    os._exit(7)
elif what == "leave":
    # ends at once, and leaves a program that has its stdout
    out.write(b"left")
    out.flush()
    subprocess.Popen([sys.executable, "-c", "import time; time.sleep(%s)" % rest[0]], close_fds=False)
    os._exit(0)
elif what == "signal":
    os.kill(os.getpid(), int(rest[0]))
    time.sleep(5)
