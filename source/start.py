"""KeyFlow mobile preview. Serve only the packaged site on loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import webbrowser

HOST = "127.0.0.1"
PORT = 48271
ROOT = Path(__file__).resolve().parent / "dist"

class LocalSite(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".js": "application/javascript",
                      ".webmanifest": "application/manifest+json",
                      ".woff2": "font/woff2", ".webp": "image/webp"}

    def send_head(self):
        if self.headers.get("Host") not in {f"{HOST}:{PORT}", f"localhost:{PORT}"}:
            self.send_error(403)
            return
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)
        return None

if __name__ == "__main__":
    with ThreadingHTTPServer((HOST, PORT), partial(LocalSite, directory=str(ROOT))) as server:
        url = f"http://{HOST}:{PORT}/phone.html"
        print(f"KeyFlow  {url}\nCtrl+C to stop", flush=True)
        if "--no-browser" not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
