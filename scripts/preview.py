"""Serve the static booking frontend on loopback."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PAGE_ROUTES = {
    **{path: "/index.html" for path in ("/", "/about", "/stays", "/dining", "/gallery", "/location", "/contact")},
    "/rooms": "/rooms.html",
    "/booking": "/booking.html",
    "/privacy": "/privacy.html",
    "/cancellation": "/cancellation.html",
    # Each dashboard view has its own address, matching backend/src/frontend.ts and .htaccess.
    **{"/admin" + view: "/admin.html" for view in ("", "/bookings", "/schedule", "/history", "/trash", "/rooms", "/promos", "/payments", "/emails")},
}
# Old and alternate addresses move permanently to their clean URL.
REDIRECTS = {"/index.html": "/", "/rooms.html": "/rooms", "/book": "/rooms", "/booking.html": "/booking", "/admin.html": "/admin", "/privacy.html": "/privacy", "/cancellation.html": "/cancellation"}
PUBLIC_FILES = frozenset(PAGE_ROUTES.values())
PUBLIC_DIRECTORIES = {
    "assets": {".jpg", ".jpeg", ".png", ".svg", ".webp", ".woff2"},
    "css": {".css"},
    "js": {".js"},
}
PAGE_CSP = "; ".join((
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    "frame-src https://www.google.com",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "form-action 'self'",
))


class PreviewHandler(SimpleHTTPRequestHandler):
    def address_allowed(self):
        headers = self.headers.get_all("Host", [])
        port = self.server.server_port
        return headers in ([f"127.0.0.1:{port}"], [f"localhost:{port}"])

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        path = urlsplit(self.path).path
        if path in PUBLIC_FILES:
            self.send_header("Content-Security-Policy", PAGE_CSP)
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
        if path in {"/admin.html", "/booking.html"}:
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Robots-Tag", "noindex, nofollow")
        super().end_headers()

    def log_request(self, code="-", size="-"):
        self.log_message("%s %s %s", self.command, urlsplit(self.path).path, code)

    def redirect(self, target):
        query = urlsplit(self.path).query
        self.send_response(301)
        self.send_header("Location", target + ("?" + query if query else ""))
        self.send_header("Content-Length", "0")
        self.end_headers()

    def not_found(self):
        page = ROOT / "404.html"
        if not page.is_file():
            self.send_error(404)
            return
        body = page.read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Security-Policy", PAGE_CSP)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def api_unavailable(self):
        body = b'{"error":"The booking API is currently unavailable."}'
        self.send_response(503)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def read_request(self):
        if not self.address_allowed():
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path == "/api" or path.startswith("/api/"):
            self.api_unavailable()
            return
        trimmed = path.rstrip("/").lower() or "/"
        # Trailing slashes redirect only for known pages, so a path can never redirect off-site.
        if trimmed in REDIRECTS or (trimmed != path and trimmed in PAGE_ROUTES):
            self.redirect(REDIRECTS.get(trimmed, trimmed))
            return
        route = PAGE_ROUTES.get(trimmed)
        if route:
            self.path = path = route
        elif not any(path.startswith(f"/{name}/") for name in PUBLIC_DIRECTORIES):
            self.not_found()
            return
        target = Path(self.translate_path(self.path)).resolve()
        relative = target.relative_to(ROOT) if target.is_relative_to(ROOT) else None
        published = relative and (
            target == ROOT / path.lstrip("/") and path in PUBLIC_FILES
            or target.suffix.lower() in PUBLIC_DIRECTORIES.get(relative.parts[0] if relative.parts else "", ())
        )
        if not target.is_file() or not published:
            self.not_found()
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
        if not self.address_allowed():
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path == "/api" or path.startswith("/api/"):
            self.api_unavailable()
            return
        self.send_error(405)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8787)
    args = parser.parse_args()
    handler = partial(PreviewHandler, directory=str(ROOT))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"Preview: http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
