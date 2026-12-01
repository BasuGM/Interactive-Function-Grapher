from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class StaticHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_request(self, code="-", size="-"):
        if isinstance(code, int) and code >= 400:
            super().log_request(code, size)


class StaticServer(ThreadingHTTPServer):
    # Two browser workers can request multiple chunks and fonts at the same time.
    request_queue_size = 64


if __name__ == "__main__":
    output = Path(__file__).resolve().parent.parent / "out"
    if not (output / "index.html").is_file():
        raise SystemExit("Run npm run build before serving the static export.")

    handler = partial(StaticHandler, directory=output)
    with StaticServer(("127.0.0.1", 4173), handler) as server:
        server.serve_forever()
