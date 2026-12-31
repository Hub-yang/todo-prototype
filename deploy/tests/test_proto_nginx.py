"""用独立前缀、单进程和随机回环端口验证实际站点规则。"""
import http.client
import io
import json
import os
import shutil
import socket
import subprocess
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from deploy import proto_release as site
from deploy.tests.test_personal_release import ORIGIN, bundle, digest

TEMPLATE = Path(__file__).resolve().parents[1] / "nginx-proto.conf.example"
SITE = "/www/wwwroot/todo-prototype"
WORKER = "assets/runner.worker-12345678.js"
WASM = "assets/core-Ab_1-6a5.wasm"
FILES = ("index.html", "favicon.png", "apple-touch-icon.png", "og-proto.png",
         "third-party.txt", "worker-licenses.txt", "phosphor-license.txt",
         "assets/index-Ab_1-6a5.js", "assets/site-Ab_1-6a5.css", WORKER, WASM)
IMMUTABLE = "public, max-age=31536000, immutable"


class ProtoNginx(unittest.TestCase):
    error_page = ""

    @classmethod
    def setUpClass(cls):
        binary = shutil.which("nginx")
        if not binary:
            raise RuntimeError("此项验收需要 PATH 中有 nginx")
        temp = tempfile.TemporaryDirectory(prefix="proto-nginx-")
        cls.addClassCleanup(temp.cleanup)
        root = Path(temp.name).resolve()
        (root / "logs").mkdir()
        (root / "shared/assets").mkdir(parents=True)
        current = root / "current"
        public = root / "v1/public"
        public.mkdir(parents=True)
        current.symlink_to("v1/public")
        cls.root = root
        cls.files = {name: name.encode() for name in FILES}
        if source := os.environ.get("PROTO_TEST_PUBLIC"):
            cls.files.update({p.relative_to(source).as_posix(): p.read_bytes()
                              for p in Path(source).rglob("*") if p.is_file()})
        for name, data in cls.files.items():
            base = root / "shared" if name.startswith("assets/") else current
            (base / name).write_bytes(data)
        for name in (".user.ini", ".env", "release.json", "deploy.log", "other.png"):
            (current / name).write_text("private")
        for name in ("invalid.wasm", ".env", "plain.js", "bad-12345678.map"):
            (root / "shared/assets" / name).write_text("private")
        # 首页存在并不代表配置生效。与本地预览逐文件对照缓存、MIME 和执行策略。
        script = """import { assetHeaders } from './scripts/preview-release.mjs';
          console.log(JSON.stringify(process.argv.slice(1).map(assetHeaders)))"""
        headers = subprocess.check_output(["node", "--input-type=module", "-e", script, *cls.files],
                                          cwd=TEMPLATE.parents[1], text=True)
        cls.expected = dict(zip(cls.files, json.loads(headers)))
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            cls.port = sock.getsockname()[1]
        rules = TEMPLATE.read_text().replace(SITE, str(root))
        # 模拟宝塔已有的 root、日志和错误页，验证没有覆盖其它站点或依赖系统配置。
        config = f"""
            daemon off;
            master_process off;
            pid logs/nginx.pid;
            error_log stderr;
            events {{}}
            http {{
              access_log off;
              client_body_temp_path body;
              proxy_temp_path proxy;
              fastcgi_temp_path fastcgi;
              uwsgi_temp_path uwsgi;
              scgi_temp_path scgi;
              server {{
                listen 127.0.0.1:{cls.port};
                root "{root}/current";
                {cls.error_page}
                {rules}
              }}
            }}
        """
        (root / "nginx.conf").write_text(config)
        cmd = [binary, "-e", "stderr", "-p", str(root) + "/", "-c", "nginx.conf"]
        subprocess.run(cmd + ["-t"], check=True)
        proc = subprocess.Popen(cmd)
        cls.addClassCleanup(cls.stop, proc)
        for _ in range(100):
            if proc.poll() is not None:
                raise RuntimeError("Nginx 提前退出")
            try:
                with socket.create_connection(("127.0.0.1", cls.port), timeout=1):
                    return
            except OSError:
                time.sleep(0.02)
        raise RuntimeError("Nginx 未启动")

    @staticmethod
    def stop(proc):
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=4)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
                raise

    def request(self, path, method="GET", **headers):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            conn.request(method, path, headers=headers)
            res = conn.getresponse()
            return res.status, res.headers, res.read()
        finally:
            conn.close()

    def test_public_bytes_and_headers(self):
        for name, data in self.files.items():
            with self.subTest(name=name):
                status, headers, content = self.request("/" + name + "?cache=1")
                self.assertEqual(status, 200)
                self.assertEqual(content, data)
                site.verify_headers(name, headers)
                for key, value in self.expected[name].items():
                    values = headers.get_all(key)
                    if key == "Content-Type":
                        value = value.split(";")[0]
                        values = [v.split(";")[0] for v in values]
                    self.assertEqual(values, [value])
                self.assertNotIn("X-Robots-Tag", headers)

    def test_head_and_revalidation(self):
        for path in ("/", "/index.html", "/third-party.txt", "/" + WORKER, "/" + WASM):
            with self.subTest(path=path):
                status, h, data = self.request(path, "HEAD")
                self.assertEqual((status, data), (200, b""))
                name = path[1:] or "index.html"
                self.assertEqual(int(h["Content-Length"]), len(self.files[name]))
                self.assertTrue(h["ETag"])
                status, headers, data = self.request(path, **{"If-None-Match": h["ETag"]})
                self.assertEqual((status, data), (304, b""))
                for received in (h, headers):
                    for key in ("Cache-Control", "Content-Security-Policy", "X-Content-Type-Options",
                                "Referrer-Policy"):
                        self.assertEqual(received.get_all(key), [self.expected[name][key]])

    def test_no_fallback_or_private_files(self):
        for path in ("/.user.ini", "/.env", "/release.json", "/deploy.log", "/other.png",
                     "/nginx.conf", "/current/index.html", "/v1/public/index.html",
                     "/shared/assets/index-Ab_1-6a5.js", "/lab", "/assets/", "/assets/.env",
                     "/assets/invalid.wasm", "/assets/bad-12345678.map", "/assets/plain.js",
                     "/assets/runner.worker-99999999.js", "/assets/no-12345678.wasm"):
            with self.subTest(path=path):
                status, headers, data = self.request(path)
                self.assertEqual(status, 404)
                self.assertEqual(headers.get_all("Cache-Control"), ["no-store"])
                self.assertEqual(headers.get_all("X-Content-Type-Options"), ["nosniff"])
                self.assertEqual(headers.get_all("Referrer-Policy"), ["no-referrer"])
                self.assertNotIn(b"private", data)
                self.assertNotIn("wasm-unsafe-eval", headers["Content-Security-Policy"])

    def test_non_read_methods(self):
        for path in ("/", "/" + WORKER):
            status, headers, _ = self.request(path, "POST")
            self.assertEqual(status, 405)
            self.assertEqual(headers.get_all("Cache-Control"), ["no-store"])
            self.assertEqual(headers.get_all("X-Content-Type-Options"), ["nosniff"])
            self.assertEqual(headers.get_all("Referrer-Policy"), ["no-referrer"])

    def test_switch_keeps_old_assets_and_rollback(self):
        new = self.root / "v2/public"
        new.mkdir(parents=True)
        (new / "index.html").write_text("next")
        other = self.root / "shared/assets/runner.worker-87654321.js"
        other.write_text("next-worker")
        for version, index in (("v2", b"next"), ("v1", self.files["index.html"])):
            link = self.root / "pending"
            link.symlink_to(version + "/public")
            link.replace(self.root / "current")
            self.assertEqual(self.request("/")[2], index)
            for name in (WORKER, "assets/" + other.name, WASM, "assets/index-Ab_1-6a5.js"):
                status, headers, data = self.request("/" + name)
                self.assertEqual(status, 200)
                self.assertEqual(data, self.files.get(name, b"next-worker"))
                self.assertEqual(headers["Cache-Control"], IMMUTABLE)
                if "runner.worker-" in name:
                    self.assertIn("'wasm-unsafe-eval'", headers["Content-Security-Policy"])

    def test_same_size_cutover_never_returns_stale_304(self):
        (self.root / "releases").mkdir()
        (self.root / "maintenance").mkdir()
        (self.root / "maintenance/index.html").write_text("starting")
        current = self.root / "current"
        current.unlink()
        current.symlink_to("maintenance")
        original_unpack = site.unpack

        def same_second(data, folder):
            original_unpack(data, folder)
            for name in site.FIXED:
                os.utime(folder / "public" / name, (1700000000, 1700000000))

        def call(command, data=b""):
            site.execute(self.root, ORIGIN, command, io.BytesIO(data), lambda *args: None)

        try:
            etag = ""
            with patch.object(site, "unpack", same_second):
                for tag in ("a", "b", "a"):
                    base = site.current(self.root)
                    version, data = bundle(tag)
                    if tag == "a" and etag:
                        call("rollback " + base)
                    else:
                        call(f"prepare {version} {base} {digest(data)}", data)
                        call(f"publish {version} {base}")
                    status, headers, body = self.request("/", **{"If-None-Match": etag})
                    self.assertEqual((status, body), (200, ("index.html" + tag).encode()))
                    etag = headers["ETag"]
                    self.assertEqual(self.request("/", **{"If-None-Match": etag})[0], 304)
        finally:
            current.unlink()
            current.symlink_to("v1/public")


class ProtoNginxWithPanelErrorPage(ProtoNginx):
    error_page = "error_page 404 /404.html;"
