#!/usr/bin/env python3
"""Local preview server for the Lowpoly Arcade site.

Static site, no build step. Picks a free port in 8060-8069 and opens the
browser. GitHub Pages serves the same files directly.
"""

import http.server
import socketserver
import sys
import threading
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
HOST = "127.0.0.1"
PORT_RANGE = range(8060, 8070)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    server = None
    for port in PORT_RANGE:
        try:
            server = Server((HOST, port), Handler)
            break
        except OSError:
            continue

    if server is None:
        print("No free port in 8060-8069.")
        input("Press Enter to exit...")
        return 1

    port = server.server_address[1]
    url = f"http://{HOST}:{port}/"
    print("Lowpoly Arcade local preview")
    print(f"Serving: {ROOT}")
    print(f"Open:    {url}")
    print("Press Ctrl+C to stop.")
    sys.stdout.flush()

    threading.Timer(0.8, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
