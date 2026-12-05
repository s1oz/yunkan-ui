"""Standard-library loopback regressions; run with PYTHONDONTWRITEBYTECODE=1."""
import contextlib
import http.client
import importlib.util
from pathlib import Path
import queue
import socket
import socketserver
import threading
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("proxy_serve", Path(__file__).resolve().parents[1] / "serve.py")
serve = importlib.util.module_from_spec(spec)
spec.loader.exec_module(serve)


class QuietHandler(serve.Handler):
    def log_message(self, *args):
        pass


@contextlib.contextmanager
def running(server):
    thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.01})
    thread.start()
    try:
        yield server
    finally:
        server.shutdown()
        server.server_close()
        thread.join(2)
        if thread.is_alive():
            raise AssertionError("server did not stop")


class RawServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = False


class ProxyTests(unittest.TestCase):
    def setUp(self):
        self.stack = contextlib.ExitStack()
        self.addCleanup(self.stack.close)
        self.requests = queue.Queue()
        self.errors = queue.Queue()
        self.respond = lambda h: h.request.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nok")
        outer = self

        class Upstream(socketserver.StreamRequestHandler):
            def handle(self):
                self.request.settimeout(2)
                try:
                    first = self.rfile.readline()
                    headers = http.client.parse_headers(self.rfile)
                    body = self.rfile.read(int(headers.get("Content-Length", "0")))
                    outer.requests.put((first, headers, body))
                    outer.respond(self)
                except Exception as exc:
                    outer.errors.put(exc)

        self.up = self.stack.enter_context(running(RawServer(("127.0.0.1", 0), Upstream)))
        base = "http://127.0.0.1:%s" % self.up.server_address[1]
        handler = type("TestHandler", (QuietHandler,), {"api_base": base, "media_base": base})
        self.proxy = self.stack.enter_context(running(serve.BoundedHTTPServer(("127.0.0.1", 0), handler)))

    def connect(self):
        conn = http.client.HTTPConnection(*self.proxy.server_address, timeout=2)
        self.addCleanup(conn.close)
        return conn

    def request(self, path="/api/test", method="GET", headers=None, body=None):
        conn = self.connect()
        conn.request(method, path, body=body, headers=headers or {})
        return conn.getresponse()

    def raw(self, headers, body=b"", half_close=False):
        sock = socket.create_connection(self.proxy.server_address, timeout=2)
        self.addCleanup(sock.close)
        sock.sendall(b"POST /api/test HTTP/1.1\r\nHost: local\r\n" + headers + b"\r\n" + body)
        if half_close:
            sock.shutdown(socket.SHUT_WR)
        response = http.client.HTTPResponse(sock)
        response.begin()
        self.addCleanup(response.close)
        return response

    def test_auth_range_and_target_dispatch(self):
        def respond(h):
            h.request.sendall(b"HTTP/1.1 206 Partial Content\r\nContent-Length: 3\r\nContent-Range: bytes 2-4/10\r\nAccept-Ranges: bytes\r\n\r\nabc")
        self.respond = respond
        for path in ("/api/video", "/live/a.ts", "/detect/a.m3u8", "/index/a.mp4", "/movie.MP4", "/healthz"):
            with self.subTest(path=path):
                response = self.request(path, headers={"Cookie": "yunkan_auth=a%2Bb", "Range": "bytes=2-4"})
                self.assertEqual(response.status, 206)
                self.assertEqual(response.getheader("Content-Length"), "3")
                self.assertEqual(response.getheader("Content-Range"), "bytes 2-4/10")
                self.assertEqual(response.read(), b"abc")
                first, headers, _ = self.requests.get(timeout=1)
                self.assertIn(path.encode(), first)
                self.assertEqual(headers["Authorization"], "Bearer a+b")
                self.assertEqual(headers["Range"], "bytes=2-4")
        response = self.request(headers={"Authorization": "Bearer explicit", "Cookie": "yunkan_auth=other"})
        response.read()
        self.assertEqual(self.requests.get(timeout=1)[1]["Authorization"], "Bearer explicit")
        handler = object.__new__(serve.Handler)
        handler.api_base, handler.media_base = "api", "media"
        for path, target in (("/api/x", "api"), ("/healthz", "api"), ("/live/x", "media"), ("/x.mp4", "media")):
            handler.path = path
            self.assertEqual(handler._proxy_base(), target)

    def test_chunked_request_exact(self):
        response = self.raw(b"Transfer-Encoding: chunked\r\n", b"2;ext=yes\r\nhe\r\n3\r\nllo\r\n0\r\nX-Test: yes\r\n\r\n")
        self.assertEqual(response.status, 200)
        self.assertEqual(response.read(), b"ok")
        _, headers, body = self.requests.get(timeout=1)
        self.assertEqual(body, b"hello")
        self.assertEqual(headers["Content-Length"], "5")
        self.assertIsNone(headers.get("Transfer-Encoding"))

    def test_invalid_framing_and_incomplete_requests(self):
        for headers, body in (
            (b"Content-Length: -1\r\n", b""),
            (b"Content-Length: xyz\r\n", b""),
            (b"Content-Length: +1\r\n", b""),
            (b"Content-Length: 1, 1\r\n", b""),
            (b"Content-Length: 1\r\nContent-Length: 1\r\n", b"a"),
            (b"Content-Length: 1\r\nTransfer-Encoding: chunked\r\n", b"a"),
            (b"Transfer-Encoding: gzip, chunked\r\n", b""),
            (b"Transfer-Encoding: chunked\r\n", b"z\r\n"),
            (b"Transfer-Encoding: chunked\r\n", b"1\r\naXX"),
            (b"Transfer-Encoding: chunked\r\n", b"1\r\na\r\n0\r\n"),
            (b"Content-Length: 10\r\n", b"abc"),
        ):
            with self.subTest(headers=headers, body=body):
                response = self.raw(headers, body, half_close=True)
                self.assertEqual(response.status, 400)
                response.read()
        self.assertTrue(self.requests.empty())

    def test_size_limits_and_multipart_allowance(self):
        with patch.object(serve, "MAX_BODY", 8), patch.object(serve, "MAX_MULTIPART", 128):
            for headers, body in ((b"Content-Length: 9\r\n", b""),
                                  (b"Transfer-Encoding: chunked\r\n", b"9\r\n"),
                                  (b"Content-Type: multipart/form-data; boundary=x\r\nContent-Length: 129\r\n", b"")):
                response = self.raw(headers, body)
                self.assertEqual(response.status, 413)
                response.read()
            multipart = b"--x\r\nContent-Disposition: form-data; name=image\r\n\r\nimage\r\n--x--\r\n"
            response = self.request("/api/me/avatar-image", "PUT", {"Content-Type": "multipart/form-data; boundary=x"}, multipart)
            self.assertEqual(response.read(), b"ok")
            self.assertEqual(self.requests.get(timeout=1)[2], multipart)
        self.assertGreaterEqual(serve.MAX_MULTIPART, 8 * 1024**3)
        self.assertGreater(serve.MAX_BODY, 5 * 1024**2)

    def test_client_idle_timeout_and_absolute_deadline(self):
        for timeout, deadline in ((0.1, 2), (2, 0.1)):
            with self.subTest(timeout=timeout, deadline=deadline):
                with patch.object(serve, "CLIENT_TIMEOUT", timeout), patch.object(serve, "CLIENT_DEADLINE", deadline):
                    response = self.raw(b"Content-Length: 10\r\n", b"a")
                    self.assertEqual(response.status, 408)
                    response.read()
        self.assertTrue(self.requests.empty())

    def test_head_proxy_and_static_match_get(self):
        for path in ("/api/test", "/live/a.mp4"):
            response = self.request(path, "HEAD")
            self.assertEqual(response.status, 200)
            self.assertEqual(response.getheader("Content-Length"), "2")
            self.assertIsNone(response.getheader("Transfer-Encoding"))
            self.assertEqual(response.read(), b"")
            self.assertTrue(self.requests.get(timeout=1)[0].startswith(b"HEAD "))
        for path in ("/", "/settings/deep-link", "/favicon.ico", "/js/api.js"):
            get = self.request(path)
            data = get.read()
            head = self.request(path, "HEAD")
            self.assertEqual(head.status, get.status)
            self.assertEqual(head.getheader("Content-Type"), get.getheader("Content-Type"))
            self.assertEqual(int(head.getheader("Content-Length")), len(data))
            self.assertEqual(head.read(), b"")

    def test_early_sse_from_partial_large_chunk(self):
        release = threading.Event()
        self.addCleanup(release.set)
        prefix = b"data: first\n\n"
        size = 128 * 1024
        def respond(h):
            h.request.sendall(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n20000\r\n" + prefix)
            if not release.wait(2):
                raise AssertionError("first event waited for complete chunk")
            h.request.sendall(b"x" * (size - len(prefix)) + b"\r\n0\r\n\r\n")
        self.respond = respond
        response = self.request("/api/events/stream")
        try:
            self.assertEqual(response.getheader("Transfer-Encoding"), "chunked")
            self.assertEqual(response.read1(65536), prefix)
        finally:
            release.set()
        self.assertEqual(len(response.read()), size - len(prefix))
        self.assertTrue(self.errors.empty())

    def test_truncated_media_and_sse_are_detectable(self):
        for path in ("/video.mp4", "/api/events/stream"):
            for framing, payload in ((b"Content-Length: 100\r\n", b"abc"),
                                     (b"Transfer-Encoding: chunked\r\n", b"3\r\nabc\r\n"),
                                     (b"Transfer-Encoding: chunked\r\n", b"3\r\nabc\r\n0\r\n"),
                                     (b"Transfer-Encoding: chunked\r\n", b"3\r\nabcXX0\r\n\r\n"),
                                     (b"Transfer-Encoding: chunked\r\n", b"-1\r\n"),
                                     (b"Transfer-Encoding: chunked\r\n", b"3\r\nabc\r\n0\n\r\n")):
                with self.subTest(path=path, payload=payload):
                    self.respond = lambda h, f=framing, p=payload: h.request.sendall(b"HTTP/1.1 200 OK\r\n" + f + b"\r\n" + p)
                    response = self.request(path)
                    self.assertEqual(response.status, 200)
                    with self.assertRaises(http.client.IncompleteRead):
                        response.read()

    def test_read_piece_is_bounded(self):
        payload = b"x" * (256 * 1024)
        self.respond = lambda h: h.request.sendall(b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n40000\r\n" + payload + b"\r\n0\r\n\r\n")
        conn = http.client.HTTPConnection(*self.up.server_address, timeout=2)
        try:
            conn.response_class = serve.StrictResponse
            conn.request("GET", "/")
            response = conn.getresponse()
            pieces = []
            while True:
                piece = serve._read_upstream_piece(response, 4096)
                if not piece:
                    break
                self.assertLessEqual(len(piece), 4096)
                pieces.append(piece)
            self.assertEqual(b"".join(pieces), payload)
        finally:
            conn.close()

    def test_no_length_and_bodyless_statuses(self):
        self.respond = lambda h: h.request.sendall(b"HTTP/1.1 200 OK\r\n\r\nabc")
        response = self.request("/video.mp4")
        self.assertEqual(response.getheader("Transfer-Encoding"), "chunked")
        self.assertEqual(response.read(), b"abc")
        for status in (204, 205, 304):
            self.respond = lambda h, s=status: h.request.sendall(f"HTTP/1.1 {s} Bodyless\r\nContent-Length: 3\r\n\r\n".encode())
            response = self.request("/api/events/stream")
            self.assertEqual(response.status, status)
            self.assertIsNone(response.getheader("Transfer-Encoding"))
            self.assertEqual(response.read(), b"")

    def test_upstream_timeout_ends_chunking_without_second_status(self):
        release = threading.Event()
        self.addCleanup(release.set)
        def respond(h):
            h.request.sendall(b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n3\r\nabc\r\n")
            release.wait(2)
        self.respond = respond
        with patch.object(serve, "UPSTREAM_TIMEOUT", 0.1):
            response = self.request("/api/events/stream")
            try:
                with self.assertRaises(http.client.IncompleteRead) as error:
                    response.read()
                self.assertEqual(error.exception.partial, b"abc")
            finally:
                release.set()

    def test_upstream_response_closed_on_head_and_failure(self):
        closed = threading.Event()
        def respond(h):
            h.request.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\n")
            if h.rfile.read(1) == b"":
                closed.set()
        self.respond = respond
        self.assertEqual(self.request("/api/test", "HEAD").read(), b"")
        self.assertTrue(closed.wait(1))
        closed.clear()
        def invalid(h):
            h.request.sendall(b"HTTP/1.1 200 OK\r\nContent-Length: invalid\r\n\r\n")
            if h.rfile.read(1) == b"":
                closed.set()
        self.respond = invalid
        response = self.request()
        self.assertEqual(response.status, 502)
        response.read()
        self.assertTrue(closed.wait(1))

    def test_worker_limit_rejects_excess_and_releases_slot(self):
        with patch.object(serve, "MAX_CLIENTS", 1):
            server = serve.BoundedHTTPServer(("127.0.0.1", 0), QuietHandler)
        with running(server):
            self.assertTrue(server._slots.acquire(blocking=False))
            try:
                with socket.create_connection(server.server_address, timeout=1) as sock:
                    self.assertEqual(sock.recv(1), b"")
            finally:
                server._slots.release()
            conn = http.client.HTTPConnection(*server.server_address, timeout=1)
            try:
                conn.request("HEAD", "/")
                self.assertEqual(conn.getresponse().status, 200)
            finally:
                conn.close()


if __name__ == "__main__":
    unittest.main()
