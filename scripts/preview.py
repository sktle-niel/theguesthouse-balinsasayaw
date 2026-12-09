"""Serve the booking frontend locally with access to the live public catalog."""

import argparse
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_API = "https://top-aquamarine-boar-39.hostingersite.com"
READ_ROUTES = {"/api/availability", "/api/catalog"}
PAGE_ROUTES = {"/": "/index.html", "/rooms": "/rooms.html", "/book": "/rooms.html", "/booking": "/booking.html", "/admin": "/admin.html"}
PUBLIC_FILES = frozenset(PAGE_ROUTES.values())
PUBLIC_DIRECTORIES = ("assets", "css", "js")
MAX_RESPONSE_BYTES = 1024 * 1024


class PreviewHandler(SimpleHTTPRequestHandler):
    def address_allowed(self):
        headers = self.headers.get_all("Host", [])
        port = self.server.server_port
        return headers in ([f"127.0.0.1:{port}"], [f"localhost:{port}"])

    def send_json(self, status, data):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def proxy_public_read(self, path):
        try:
            with urlopen(PUBLIC_API + path, timeout=8) as upstream:
                body = upstream.read(MAX_RESPONSE_BYTES + 1)
                if len(body) > MAX_RESPONSE_BYTES:
                    raise ValueError("Public API response exceeded the preview limit")
                data = json.loads(body)
                if not isinstance(data, dict):
                    raise ValueError("Expected an API response object")
        except HTTPError as error:
            error.close()
            if path == "/api/catalog" and error.code == 404:
                # The deployed API may predate the optional catalog endpoint.
                # The browser will keep the published estimate until a server quote is available.
                self.send_response(204)
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                return
            if error.code == 429:
                self.send_json(429, {"error": "Too many requests. Please try again shortly."})
            else:
                self.send_json(502, {"error": "The live API did not return data."})
            return
        except (URLError, OSError, ValueError):
            self.send_json(502, {"error": "The live API could not be reached from the preview."})
            return
        self.send_json(200, data)

    def read_request(self):
        if not self.address_allowed():
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path == "/api/preview-mode" and self.command == "GET":
            self.send_json(200, {"paymongoTest": False})
            return
        if path in READ_ROUTES and self.command == "GET":
            self.proxy_public_read(path)
            return
        if path.startswith("/api/"):
            self.send_json(403, {"error": "The local preview supports room availability only."})
            return
        if path.rstrip("/") in ("/rooms", "/booking", "/book", "/admin") or path == "/":
            self.path = PAGE_ROUTES[path.rstrip("/") or "/"]
            path = self.path
        if path not in PUBLIC_FILES and not any(path.startswith(f"/{name}/") for name in PUBLIC_DIRECTORIES):
            self.send_error(404)
            return
        target = Path(self.translate_path(self.path)).resolve()
        public_roots = tuple(ROOT / name for name in PUBLIC_DIRECTORIES)
        if not target.is_file() or (
            target not in {ROOT / page.lstrip("/") for page in PUBLIC_FILES}
            and not any(target.is_relative_to(root) for root in public_roots)
        ):
            self.send_error(404)
            return
        if self.command == "HEAD":
            super().do_HEAD()
        else:
            super().do_GET()

    def do_GET(self):
        self.read_request()

    def do_HEAD(self):
        self.read_request()

    def do_POST(self):
        self.send_json(403, {"error": "Bookings and payments are disabled in the local preview."})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    handler = partial(PreviewHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"Preview: http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
