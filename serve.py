#!/usr/bin/env python3
"""YunKan-UI — static files + same-origin reverse proxy to the YunKan API."""

from __future__ import annotations

import argparse
import http.client
import math
import os
import re
import socket
import sys
import tempfile
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parent / "public"
DEFAULT_API = os.environ.get("YUNKAN_API", os.environ.get("SKYVIEW_API", "http://127.0.0.1:23326"))
DEFAULT_MEDIA = os.environ.get("YUNKAN_MEDIA", "http://127.0.0.1:23406")
API_PREFIXES = ("/api/", "/healthz")
MEDIA_PREFIXES = ("/live/", "/detect/", "/index/")
MEDIA_EXTS = (".m3u8", ".ts", ".flv", ".mp4")
HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
       "te", "trailer", "trailers", "transfer-encoding", "upgrade", "host", "content-length"}


def _env_limit(name, default, convert=int):
    value = convert(os.environ.get(name, default))
    if value <= 0 or not math.isfinite(value):
        raise ValueError(f"{name} must be positive")
    return value


# API.md documents multipart images (including 5MB avatars) and model tar imports
# without a model size cap. Spool to disk, not RAM; operators can raise these caps.
CLIENT_TIMEOUT = _env_limit("YUNKAN_CLIENT_TIMEOUT", "30", float)
CLIENT_DEADLINE = _env_limit("YUNKAN_CLIENT_DEADLINE", "1800", float)
MAX_BODY = _env_limit("YUNKAN_MAX_BODY", str(32 * 1024**2))
MAX_MULTIPART = _env_limit("YUNKAN_MAX_MULTIPART", str(8 * 1024**3))
MAX_CLIENTS = _env_limit("YUNKAN_MAX_CLIENTS", "64")
UPSTREAM_TIMEOUT = _env_limit("YUNKAN_UPSTREAM_TIMEOUT", "300", float)


def _is_stream(path: str, content_type: str) -> bool:
    return "text/event-stream" in (content_type or "").lower() or path.rstrip("/").endswith("/stream")


class StrictResponse(http.client.HTTPResponse):
    """Use stdlib read1 streaming, but require complete chunk delimiters/trailers."""

    def _read_next_chunk_size(self):
        line = self.fp.readline(65537)
        number = line[:-2].split(b";", 1)[0]
        if len(line) > 65536 or not line.endswith(b"\r\n") or not re.fullmatch(b"[0-9a-fA-F]+", number):
            raise http.client.IncompleteRead(b"")
        return int(number, 16)

    def _get_chunk_left(self):
        if self.chunk_left == 0:
            if self._safe_read(2) != b"\r\n":
                raise http.client.IncompleteRead(b"")
            self.chunk_left = None
        return super()._get_chunk_left()

    def _read_and_discard_trailer(self):
        for _ in range(101):
            line = self.fp.readline(65537)
            if line == b"\r\n":
                return
            if not line.endswith(b"\r\n") or len(line) > 65536:
                raise http.client.IncompleteRead(b"")
        raise http.client.HTTPException("too many trailers")


def _read_upstream_piece(resp, size=64 * 1024) -> bytes:
    remaining = resp.length
    data = resp.read1(size)
    if not data and remaining not in (None, 0):
        raise http.client.IncompleteRead(b"", remaining)
    return data


class BoundedHTTPServer(ThreadingHTTPServer):
    """Bound accepted workers, including clients stalled in headers."""

    def __init__(self, *args, **kwargs):
        self._slots = threading.BoundedSemaphore(MAX_CLIENTS)
        super().__init__(*args, **kwargs)

    def process_request(self, request, client_address):
        if not self._slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except BaseException:
            self._slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self._slots.release()


class Handler(SimpleHTTPRequestHandler):
    api_base = DEFAULT_API
    media_base = DEFAULT_MEDIA

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def setup(self):
        super().setup()
        self.connection.settimeout(CLIENT_TIMEOUT)
        self._expired = False
        self._deadline = threading.Timer(CLIENT_DEADLINE, self._expire_read)
        self._deadline.daemon = True
        self._deadline.start()

    def _expire_read(self):
        self._expired = True
        try:
            self.connection.shutdown(socket.SHUT_RD)
        except OSError:
            pass

    def finish(self):
        self._deadline.cancel()
        super().finish()

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def do_OPTIONS(self):
        if self._is_api():
            self._proxy()
        else:
            self.send_response(204)
            self.end_headers()

    def do_HEAD(self):
        self._get_or_head()

    def do_GET(self):
        self._get_or_head()

    def _get_or_head(self):
        if self._is_api():
            self._proxy()
            return
        path = urlsplit(self.path).path
        if path == "/favicon.ico":
            self.path = "/favicon.svg"
        else:
            full = ROOT / path.lstrip("/")
            if path == "/" or not full.exists() or full.is_dir():
                self.path = "/index.html"
        if self.command == "HEAD":
            return SimpleHTTPRequestHandler.do_HEAD(self)
        return SimpleHTTPRequestHandler.do_GET(self)

    def do_POST(self):
        self._proxy_or_404()

    def do_PUT(self):
        self._proxy_or_404()

    def do_PATCH(self):
        self._proxy_or_404()

    def do_DELETE(self):
        self._proxy_or_404()

    def _proxy_or_404(self):
        if self._is_api():
            self._proxy()
        else:
            self.send_error(404)

    def _is_api(self) -> bool:
        path = urlsplit(self.path).path
        if path == "/healthz" or path.startswith(API_PREFIXES) or path.startswith(MEDIA_PREFIXES):
            return True
        return any(path.lower().endswith(ext) for ext in MEDIA_EXTS)

    def _proxy_base(self):
        path = urlsplit(self.path).path
        return self.api_base if path == "/healthz" or path.startswith("/api/") else self.media_base

    def _cookie(self, name: str) -> str:
        for part in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == name:
                return v
        return ""

    def _request_body(self, body):
        lengths = self.headers.get_all("Content-Length", [])
        encodings = self.headers.get_all("Transfer-Encoding", [])
        if (lengths and encodings) or len(lengths) > 1:
            raise ValueError("ambiguous request framing")
        length = 0
        if lengths:
            if not re.fullmatch(r"[0-9]+", lengths[0].strip()):
                raise ValueError("invalid Content-Length")
            length = int(lengths[0])
        if encodings and (len(encodings) != 1 or encodings[0].strip().lower() != "chunked"):
            raise ValueError("unsupported Transfer-Encoding")
        multipart = self.headers.get("Content-Type", "").lower().startswith("multipart/form-data")
        limit = MAX_MULTIPART if multipart else MAX_BODY
        if length > limit:
            raise OverflowError("request body too large")

        def exact(n):
            while n:
                data = self.rfile.read1(min(n, 65536))
                if self._expired:
                    raise socket.timeout("client deadline")
                if not data:
                    raise ValueError("incomplete request body")
                body.write(data)
                n -= len(data)

        if not encodings:
            exact(length)
            return length
        total = 0
        while True:
            line = self.rfile.readline(8193)
            if self._expired:
                raise socket.timeout("client deadline")
            if len(line) > 8192 or not line.endswith(b"\r\n"):
                raise ValueError("invalid chunk size line")
            number = line[:-2].split(b";", 1)[0]
            if not re.fullmatch(b"[0-9a-fA-F]+", number):
                raise ValueError("invalid chunk size")
            count = int(number, 16)
            if total + count > limit:
                raise OverflowError("request body too large")
            if count == 0:
                for _ in range(100):
                    line = self.rfile.readline(8193)
                    if line == b"\r\n":
                        return total
                    if len(line) > 8192 or not line.endswith(b"\r\n") or b":" not in line:
                        raise ValueError("invalid chunk trailer")
                raise ValueError("too many chunk trailers")
            exact(count)
            total += count
            if self.rfile.read(2) != b"\r\n":
                raise ValueError("invalid chunk delimiter")

    def _proxy(self):
        self.close_connection = True
        conn = None
        resp = None
        started = False
        try:
            with tempfile.TemporaryFile() as body:
                try:
                    length = self._request_body(body)
                except socket.timeout:
                    started = True
                    self.send_error(408, "Client read timeout")
                    return
                except OverflowError:
                    started = True
                    self.send_error(413, "Request body too large")
                    return
                except ValueError as exc:
                    started = True
                    self.send_error(408 if self._expired else 400, str(exc))
                    return
                finally:
                    self._deadline.cancel()
                body.seek(0)
                api = urlsplit(self._proxy_base())
                host, port = api.hostname, api.port or (443 if api.scheme == "https" else 80)
                tokens = {v.strip().lower() for v in self.headers.get("Connection", "").split(",")}
                headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP | tokens}
                headers["Host"] = f"{host}:{port}" if port not in (80, 443) else host
                headers["Content-Length"] = str(length)
                if not any(k.lower() == "authorization" for k in headers):
                    tok = self._cookie("yunkan_auth")
                    if tok:
                        headers["Authorization"] = f"Bearer {unquote(tok)}"
                conn_cls = http.client.HTTPSConnection if api.scheme == "https" else http.client.HTTPConnection
                conn = conn_cls(host, port, timeout=UPSTREAM_TIMEOUT)
                conn.response_class = StrictResponse
                conn.request(self.command, self.path, body=body, headers=headers)
                resp = conn.getresponse()

            bodyless_status = 100 <= resp.status < 200 or resp.status in (204, 205, 304)
            bodyless = self.command == "HEAD" or bodyless_status
            lengths = resp.headers.get_all("Content-Length", [])
            transfer = resp.headers.get_all("Transfer-Encoding", [])
            if transfer and (len(transfer) != 1 or transfer[0].strip().lower() != "chunked"):
                raise http.client.HTTPException("unsupported upstream transfer encoding")
            if lengths and not transfer:
                if len(lengths) != 1 or not re.fullmatch(r"[0-9]+", lengths[0].strip()):
                    raise http.client.HTTPException("invalid upstream Content-Length")
                response_length = int(lengths[0])
            else:
                response_length = None
            stream = _is_stream(urlsplit(self.path).path, resp.getheader("Content-Type", ""))
            chunked = not bodyless and (stream or response_length is None)
            self.protocol_version = "HTTP/1.1"
            self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
            started = True
            self.send_response(resp.status)
            tokens = {v.strip().lower() for v in resp.getheader("Connection", "").split(",")}
            for k, v in resp.getheaders():
                if k.lower() not in HOP | tokens:
                    self.send_header(k, v)
            if chunked:
                self.send_header("Transfer-Encoding", "chunked")
            elif response_length is not None and (not bodyless_status or resp.status == 304):
                self.send_header("Content-Length", str(response_length))
            elif resp.status == 205:
                self.send_header("Content-Length", "0")
            if stream:
                self.send_header("Cache-Control", "no-cache, no-transform")
                self.send_header("X-Accel-Buffering", "no")
            self.send_header("Connection", "close")
            self.end_headers()
            if bodyless:
                return
            while True:
                chunk = _read_upstream_piece(resp)
                if not chunk:
                    break
                if chunked:
                    self.wfile.write(b"%X\r\n" % len(chunk) + chunk + b"\r\n")
                else:
                    self.wfile.write(chunk)
                self.wfile.flush()
            if chunked:
                self.wfile.write(b"0\r\n\r\n")
                self.wfile.flush()
        except (OSError, http.client.HTTPException, ValueError) as exc:
            if not started:
                try:
                    self.send_error(502, "Upstream proxy failure")
                except OSError:
                    pass
            self.log_message("proxy ended: %s", exc)
        finally:
            if resp is not None:
                resp.close()
            if conn is not None:
                conn.close()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    p = argparse.ArgumentParser(description="YunKan-UI")
    p.add_argument("--api", default=DEFAULT_API, help="后端 API 地址")
    p.add_argument("--media", default=DEFAULT_MEDIA, help="原 UI / 媒体代理（HLS）")
    p.add_argument("--host", default="0.0.0.0")
    p.add_argument("--port", type=int, default=int(os.environ.get("PORT", "18081")))
    p.add_argument("--open", action="store_true", help="启动后打开浏览器")
    args = p.parse_args()
    if not ROOT.exists():
        sys.exit(f"missing {ROOT}")
    Handler.api_base = args.api.rstrip("/")
    Handler.media_base = args.media.rstrip("/")
    httpd = BoundedHTTPServer((args.host, args.port), Handler)
    url = f"http://127.0.0.1:{args.port}"
    print(f"YunKan-UI        {url}")
    print(f"Preview          {url}/?demo=1")
    print(f"API proxy        {Handler.api_base}")
    print(f"Media proxy      {Handler.media_base}")
    print("Ctrl+C 退出。")
    if args.open:
        webbrowser.open(f"{url}/?demo=1")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
