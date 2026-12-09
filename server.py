"""Dead Air on Channel Nine - local server for the browser room.

Serves the room's own files to your browser at http://127.0.0.1:8081.
Standard library only: nothing to install, nothing downloaded.

- Listens on 127.0.0.1 only, so no other computer can reach it.
- Serves only index.html, favicon.svg, css/, js/ and downloads/. Everything else is 404.
- Read-only: it never writes files, runs commands or contacts the internet.
- A Host allow-list blocks DNS-rebinding attacks from web pages.

Run it with the launchers (start.sh, start-windows.bat) or: python3 server.py
"""

import hashlib
import json
import os
import socketserver
import sys
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer
from urllib.parse import unquote, urlsplit
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parent
NAME = "dead-air-on-channel-nine"
PORT = int(os.getenv("C9_PORT", "8081"))
PORT_TRIES = 20
HOST = "127.0.0.1"
PUBLIC_FILES = {"index.html", "favicon.svg"}
PUBLIC_DIRS = {"css", "js", "downloads"}
TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".zip": "application/zip",
}
CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; "
    "connect-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; "
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'; "
    "require-trusted-types-for 'script'; trusted-types 'none'"
)
SECURITY_HEADERS = {
    "Content-Security-Policy": CSP,
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), usb=(), payment=()",
    "Cache-Control": "no-store",
}


def public_path(url_path):
    """Map a request path to a file the room may serve, or None."""
    try:
        rel = unquote(urlsplit(url_path).path, errors="strict").lstrip("/")
    except (UnicodeDecodeError, ValueError):
        return None
    if rel == "":
        rel = "index.html"
    if "\\" in rel or "\x00" in rel:
        return None
    parts = rel.split("/")
    if any(p in ("", ".", "..") or p.startswith(".") for p in parts):
        return None
    if not (rel in PUBLIC_FILES or (len(parts) > 1 and parts[0] in PUBLIC_DIRS)):
        return None
    target = (ROOT / rel).resolve()
    if ROOT not in target.parents or not target.is_file():
        return None
    if target.suffix not in TYPES:
        return None
    return target


def build_id():
    """A fingerprint of the served files, so a second launch can recognise this copy."""
    digest = hashlib.sha256()
    for path in sorted([ROOT / f for f in PUBLIC_FILES] + [p for d in PUBLIC_DIRS for p in (ROOT / d).rglob("*") if p.is_file()]):
        digest.update(path.relative_to(ROOT).as_posix().encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()[:16]


BUILD = build_id()


class Handler(BaseHTTPRequestHandler):
    def version_string(self):
        return "ChannelNine"

    def log_message(self, *args):
        pass  # keep the window quiet; nothing is logged to disk

    def _host_ok(self):
        host = (self.headers.get("Host") or "").strip().lower()
        port = self.server.server_address[1]
        return host in {f"127.0.0.1:{port}", f"localhost:{port}"}

    def _send(self, status, body=b"", content_type="text/plain; charset=utf-8", head=False):
        self.send_response(status)
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        if content_type == "application/zip":
            self.send_header("Content-Disposition", "attachment")
        self.end_headers()
        if not head:
            self.wfile.write(body)

    def _get(self, head):
        if not self._host_ok():
            self._send(HTTPStatus.MISDIRECTED_REQUEST, b"Unknown host", head=head)
            return
        if urlsplit(self.path).path == "/health":
            body = json.dumps({"room": NAME, "build": BUILD}).encode()
            self._send(HTTPStatus.OK, body, "application/json", head=head)
            return
        target = public_path(self.path)
        if target is None:
            self._send(HTTPStatus.NOT_FOUND, b"Not found", head=head)
            return
        self._send(HTTPStatus.OK, target.read_bytes(), TYPES[target.suffix], head=head)

    def do_GET(self):
        self._get(head=False)

    def do_HEAD(self):
        self._get(head=True)

    def _refuse(self):
        self._send(HTTPStatus.METHOD_NOT_ALLOWED, b"Method not allowed")

    do_POST = do_PUT = do_DELETE = do_PATCH = do_OPTIONS = _refuse


def running_room(port):
    """Return "same" if this exact build answers on the port, "other" for a different copy, else None."""
    try:
        with build_opener(ProxyHandler({})).open(f"http://127.0.0.1:{port}/health", timeout=2) as response:
            data = json.loads(response.read(512))
    except Exception:
        return None
    if data.get("room") != NAME:
        return None
    return "same" if data.get("build") == BUILD else "other"


class RoomServer(ThreadingHTTPServer):
    # On Windows, address reuse would let two servers share one port, so it stays off there.
    allow_reuse_address = os.name != "nt"
    daemon_threads = True

    def server_bind(self):
        if os.name == "nt" and hasattr(__import__("socket"), "SO_EXCLUSIVEADDRUSE"):
            import socket
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        # Bind directly instead of via HTTPServer.server_bind, which does a reverse DNS lookup
        # (socket.getfqdn) that can stall startup for half a minute on some networks.
        socketserver.TCPServer.server_bind(self)
        host, port = self.server_address[:2]
        self.server_name, self.server_port = host, port


def make_server(port):
    return RoomServer((HOST, port), Handler)


def smoke_test(port):
    """Used by the launchers' self-check: fetch the page through the real server, then stop."""
    opener = build_opener(ProxyHandler({}))
    with opener.open(f"http://127.0.0.1:{port}/", timeout=5) as response:
        page = response.read()
        ok = response.status == 200 and b"Dead Air on Channel Nine" in page
    print("  Self-check passed." if ok else "  Self-check FAILED.", flush=True)
    return ok


def main():
    if os.getenv("C9_HOST", HOST) != HOST:
        print(f"\n  Refusing to listen on {os.getenv('C9_HOST')}: the room only runs on this computer (127.0.0.1).\n")
        return 2
    smoke = os.getenv("C9_SMOKE") == "1"
    quiet_browser = smoke or os.getenv("C9_NO_BROWSER") == "1"

    others = []
    if not smoke:
        for port in range(PORT, PORT + PORT_TRIES):
            found = running_room(port)
            if found == "same":
                url = f"http://127.0.0.1:{port}"
                print(f"\n  The room is already running at {url}. Opening it in your browser.\n", flush=True)
                if not quiet_browser:
                    webbrowser.open(url)
                return 0
            if found == "other":
                others.append(port)

    server = None
    for port in range(PORT, PORT + PORT_TRIES):
        try:
            server = make_server(port)
            break
        except OSError:
            continue
    if server is None:
        print(f"\n  Ports {PORT}-{PORT + PORT_TRIES - 1} are all busy. Close another program and try again.\n")
        return 1

    url = f"http://127.0.0.1:{port}"
    print("\n  Dead Air on Channel Nine - overnight producer's desk")
    print(f"  Open {url} in your browser.")
    if port != PORT:
        print(f"  (Port {PORT} was busy, so the room is using port {port}.)")
    for other in others:
        print(f"  Note: a different version of the room is still running on port {other}. Close its window to avoid confusion.")
    print("  Keep this window open while you play. Press Ctrl+C to stop.\n", flush=True)

    if smoke:
        def check():
            try:
                server.smoke_ok = smoke_test(port)
            except OSError as error:
                print(f"  Self-check FAILED: {error}", flush=True)
            finally:
                server.shutdown()
        Timer(0.3, check).start()
        server.serve_forever()
        server.server_close()
        return 0 if getattr(server, "smoke_ok", False) else 1

    if not quiet_browser:
        Timer(1.0, webbrowser.open, (url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n  Room stopped. You can close this window.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
