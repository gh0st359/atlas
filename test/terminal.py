"""A real PTY and a gated SSE fixture. No provider credentials or Python dependencies."""
import fcntl
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import pty
import select
import struct
import subprocess
import tempfile
import termios
import threading
import time

release = threading.Event()
binary = Path(__file__).resolve().parents[1] / "bin" / "atlas.js"


class Provider(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert body["stream"] is True
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()

        def send(text):
            event = {"choices": [{"delta": {"content": text}}]}
            self.wfile.write(("data: " + json.dumps(event) + "\n\n").encode())
            self.wfile.flush()

        send("First part")
        assert release.wait(20), "client did not render partial response"
        send(" arrived")
        self.wfile.write(b"data: [DONE]\n\n")


def run(cwd, profile, fresh):
    master, slave = pty.openpty()
    fcntl.ioctl(slave, termios.TIOCSWINSZ, struct.pack("HHHH", 32, 120, 0, 0))
    env = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "TMPDIR", "LANG")}
    env.update(ATLAS_HOME=str(profile), TERM="xterm-256color")
    launch = [os.environ["ATLAS_TEST_BIN"]] if os.getenv("ATLAS_TEST_BIN") else ["node", binary]
    proc = subprocess.Popen(launch, env=env, cwd=cwd,
                            stdin=slave, stdout=slave, stderr=slave)
    os.close(slave)
    data = bytearray()

    def expect(text):
        until = time.monotonic() + 15
        while text.encode() not in data:
            if time.monotonic() > until or proc.poll() is not None:
                raise AssertionError((text, data[-2500:]))
            if select.select([master], [], [], .1)[0]:
                data.extend(os.read(master, 65536))

    def send(text):
        data.clear()
        os.write(master, text.encode())

    def snapshot(name):
        if os.getenv("ATLAS_TEST_CAPTURE"):
            (Path(os.environ["ATLAS_TEST_CAPTURE"]) / name).write_bytes(data)

    try:
        expect("\033[?1049h")
        if fresh:
            expect("Explore Atlas")
            snapshot("start.ansi")
            send("\033[B\033[B\r")
            expect("No model")
        else:
            expect("What can I help with?")
            snapshot("home.ansi")
            send("\033[200~Read my notes\nand summarize\033[201~")
            expect("and summarize")
            assert not release.is_set()
            send("\r")
            expect("First part")
            assert b"arrived" not in data
            snapshot("stream.ansi")
            release.set()
            expect("First part arrived")
            expect("Ready")
            send("\013")
            expect("Sessions")
            send("\033")
            expect("Ctrl K menu")
        send("/exit\r")
        expect("\033[?1049l")
        assert proc.wait(5) == 0
    finally:
        if proc.poll() is None:
            proc.kill()
            proc.wait()
        os.close(master)


with tempfile.TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1", 0), Provider) as server:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    profile = Path(tmp) / "profile"
    profile.mkdir()
    cwd = Path(tmp) / "Field notes"
    cwd.mkdir()
    run(cwd, profile, True)
    model = {"api": "chat", "keyless": True, "models": ["slow"],
             "baseUrl": "http://127.0.0.1:" + str(server.server_port)}
    (profile / "config.json").write_text(json.dumps({"model": "fixture/slow", "providers": {"fixture": model}}))
    run(cwd, profile, False)
    server.shutdown()
    print("Verified first run, bracketed paste, live SSE, command palette and terminal restoration.")
