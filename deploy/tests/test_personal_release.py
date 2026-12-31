"""不用真实 SSH、站点或 GitHub。所有版本均位于本测试的临时目录。"""
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest
from email.message import Message
from pathlib import Path
from unittest.mock import Mock, patch

from deploy import proto_release as site

ORIGIN = "https://proto.personal-sample.dev"
MAINTENANCE = "maintenance"
FIXED = ("index.html", "apple-touch-icon.png", "favicon.png", "og-proto.png",
         "third-party.txt", "phosphor-license.txt", "worker-licenses.txt")
SHARED = "assets/core-12345678.wasm"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def bundle(tag="a", run=100, *, origin=ORIGIN, dirty=False, overrides=None, link=False, conflict=False):
    commit = tag * 40
    files = {name: (name + tag).encode() for name in FIXED}
    files[SHARED] = b"changed" if conflict else b"common"
    files[f"assets/index-{tag * 8}.js"] = b"entry"
    files[f"assets/runner.worker-{tag * 8}.js"] = b"worker"
    manifest = json.dumps(dict(commit=commit, dirty=dirty, origin=origin,
                               files={k: digest(v) for k, v in files.items()})).encode()
    items = {"release.json": manifest, **{"public/" + k: v for k, v in files.items()}, **(overrides or {})}
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode="w") as tar:
        for name, content in items.items():
            info = tarfile.TarInfo(name)
            info.size = len(content)
            if link and name == "public/favicon.png":
                info.type = tarfile.SYMTYPE
                info.linkname = "../../outside"
            tar.addfile(info, io.BytesIO(content))
    return f"{commit}-{run}-{digest(manifest)}", stream.getvalue()


class Site(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="proto-release-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        for folder in ("releases", "maintenance", "shared/assets"):
            (self.root / folder).mkdir(parents=True)
        (self.root / "maintenance/index.html").write_text("maintenance")
        (self.root / "current").symlink_to("maintenance")
        self.probe = Mock()

    def call(self, command, data=b""):
        return site.execute(self.root, ORIGIN, command, io.BytesIO(data), self.probe)

    def prepare(self, tag="a", **options):
        version, data = bundle(tag, **options)
        base = self.call("status")
        self.call(f"prepare {version} {base} {digest(data)}", data)
        return version

    def install(self, tag):
        base = self.call("status")
        version = self.prepare(tag)
        self.call(f"publish {version} {base}")
        return version

    def test_first_update_and_rollback(self):
        a = self.prepare()
        self.assertEqual(self.call("status"), MAINTENANCE)
        self.assertEqual(list((self.root / "shared/assets").iterdir()), [])
        self.assertFalse(self.probe.called)
        self.call(f"publish {a} maintenance")
        b = self.install("b")
        self.assertEqual(self.call("status"), b)
        self.assertEqual((self.root / "current/index.html").read_text(), "index.htmlb")
        self.assertFalse((self.root / "current/release.json").exists())
        self.call("rollback " + b)
        self.assertEqual(self.call("status"), a)
        for tag in ("a", "b"):
            self.assertTrue((self.root / f"shared/assets/runner.worker-{tag * 8}.js").is_file())
        self.assertEqual(self.probe.call_count, 3)

    def test_failed_probe_only_reverts_this_switch(self):
        self.probe.side_effect = [RuntimeError("unhealthy"), None]
        with self.assertRaisesRegex(RuntimeError, "unhealthy"):
            self.install("a")
        self.assertEqual(self.call("status"), MAINTENANCE)
        self.probe.side_effect = None
        b = self.install("b")
        self.probe.side_effect = [RuntimeError("offline"), None]
        with self.assertRaisesRegex(RuntimeError, "offline"):
            self.install("c")
        self.assertEqual(self.call("status"), b)

        def takeover(*args):
            (self.root / "other").symlink_to("maintenance")
            (self.root / "other").replace(self.root / "current")
            raise RuntimeError("changed")
        self.probe.side_effect = takeover
        with self.assertRaises(RuntimeError):
            self.install("d")
        self.assertEqual(self.call("status"), MAINTENANCE)

    def test_recover_missing_shared_file_then_probe_active_again(self):
        a = self.install("a")
        b = self.prepare("b")
        seen = []
        shared = self.root / "shared" / SHARED

        def probe(_, files):
            seen.append(site.current(self.root))
            if len(seen) == 1:
                shared.unlink()
                raise RuntimeError("missing WASM")
            self.assertEqual(digest(shared.read_bytes()), files[SHARED])

        self.probe.side_effect = probe
        with self.assertRaisesRegex(RuntimeError, "missing WASM"):
            self.call(f"publish {b} {a}")
        self.assertEqual(seen, [b, a])
        self.assertEqual(shared.read_bytes(), b"common")

    def test_recovered_wasm_survives_cleanup_of_failed_candidate(self):
        a = self.install("a")
        b = self.prepare("b")
        shared = self.root / "shared" / SHARED
        shared.unlink()
        self.probe.side_effect = [RuntimeError("bad index"), None]
        with self.assertRaisesRegex(RuntimeError, "bad index"):
            self.call(f"publish {b} {a}")
        self.assertEqual(self.call("status"), a)
        self.assertEqual(shared.read_bytes(), b"common")

        failed = self.root / "releases" / b
        old = time.time() - 2 * site.GRACE
        os.utime(failed, (old, old))
        self.prepare("c")
        self.assertFalse(failed.exists())
        self.assertTrue(shared.is_file())
        self.assertTrue(shared.samefile(self.root / "current" / SHARED))

    def test_interrupted_switch_never_lends_the_only_shared_link_to_a_candidate(self):
        a = self.install("a")
        b = self.prepare("b")
        shared = self.root / "shared" / SHARED
        shared.unlink()
        with patch.object(site, "switch", side_effect=OSError("no space")):
            with self.assertRaisesRegex(OSError, "no space"):
                self.call(f"publish {b} {a}")
        self.assertEqual(self.call("status"), a)
        self.assertTrue(shared.samefile(self.root / "current" / SHARED))

    def test_rebuilt_link_requires_membership_in_active_release(self):
        a = self.install("a")
        b = self.prepare("b")
        extra = "assets/runner.worker-bbbbbbbb.js"
        (self.root / "current" / extra).write_bytes(b"worker")
        with self.assertRaises(ValueError):
            self.call(f"publish {b} {a}")
        self.assertEqual(self.call("status"), a)
        self.assertFalse((self.root / "shared" / extra).exists())

    def test_retirement_error_does_not_skip_restored_site_check(self):
        a = self.install("a")
        b = self.prepare("b")
        checked = []

        def probe(*args):
            checked.append(site.current(self.root))
            if checked[-1] == b:
                cannot_stamp = patch.object(site.os, "utime", side_effect=OSError("no space"))
                cannot_stamp.start()
                self.addCleanup(cannot_stamp.stop)
                raise RuntimeError("offline")

        self.probe.side_effect = probe
        with self.assertRaises((RuntimeError, OSError)):
            self.call(f"publish {b} {a}")
        self.assertEqual(checked, [b, a])
        self.assertEqual(self.call("status"), a)

    def test_failed_rollback_renews_grace_for_briefly_visible_version(self):
        a = self.install("a")
        b = self.install("b")
        retired = self.root / "releases" / a
        old = time.time() - 2 * site.GRACE
        os.utime(retired, (old, old))
        self.probe.side_effect = [RuntimeError("offline"), None]
        with self.assertRaisesRegex(RuntimeError, "offline"):
            self.call("rollback " + b)
        self.assertEqual(self.call("status"), b)

        self.probe.side_effect = None
        self.install("c")
        self.prepare("d")
        self.assertTrue((self.root / "shared/assets/runner.worker-aaaaaaaa.js").is_file())
        self.assertTrue(retired.is_dir())

    def test_unrecoverable_conflict_is_reported_without_overwrite(self):
        a = self.install("a")
        b = self.prepare("b")
        shared = self.root / "shared" / SHARED

        def conflict(*args):
            shared.unlink()
            shared.write_bytes(b"manual")
            raise RuntimeError("unexpected bytes")

        self.probe.side_effect = conflict
        with self.assertRaisesRegex(RuntimeError, "回退后"):
            self.call(f"publish {b} {a}")
        self.assertEqual(self.call("status"), a)
        self.assertEqual(shared.read_bytes(), b"manual")

    def test_stale_candidate_repeat_and_concurrent_lock(self):
        a = self.prepare()
        b = self.install("b")
        for cmd in (f"publish {a} {b}", f"publish {a} maintenance", f"rollback {a}", f"publish {b} {b}"):
            with self.subTest(command=cmd), self.assertRaises(ValueError):
                self.call(cmd)
        with self.assertRaises(ValueError):
            self.prepare("a")
        with site.site_lock(self.root), self.assertRaises(BlockingIOError):
            self.call(f"rollback {b}")
        self.assertEqual(self.call("status"), b)

    def test_invalid_transfer_never_switches(self):
        a = self.install("a")
        for options in ({"dirty": True}, {"origin": "https://other.dev"}, {"link": True},
                        {"conflict": True}, {"overrides": {"../escape": b"bad"}},
                        {"overrides": {"public/.env": b"bad"}},
                        {"overrides": {"public/index.html": b"changed"}}):
            with self.subTest(options=options), self.assertRaises(ValueError):
                self.prepare("b", **options)
        b, data = bundle("b")
        with self.assertRaises(ValueError):
            self.call(f"prepare {b} {a} {digest(data)}", data[:-2])
        with self.assertRaises(ValueError):
            self.call(f"prepare {b.replace('b' * 40, 'e' * 40)} {a} {digest(data)}", data)
        with patch.object(site.shutil, "disk_usage", return_value=Mock(free=0)), self.assertRaises(ValueError):
            self.prepare("b")
        self.assertEqual(self.call("status"), a)
        self.assertEqual(list((self.root / "releases").iterdir()), [self.root / "releases" / a])

    def test_no_shell_or_untrusted_paths(self):
        for cmd in ("", "status\n", "status; pwd", "prepare ../bad", "rm", "rollback maintenance",
                    "publish current maintenance", "rollback " + "a" * 40):
            with self.subTest(command=cmd), self.assertRaises(ValueError):
                self.call(cmd)
        outside = self.root / "elsewhere"
        outside.mkdir()
        (self.root / "shared/assets").rmdir()
        (self.root / "shared/assets").symlink_to(outside)
        with self.assertRaises(ValueError):
            self.prepare()
        self.assertFalse(list(outside.iterdir()))

    def test_recheck_candidate_before_switch(self):
        a = self.prepare()
        page = self.root / "releases" / a / "public/index.html"
        page.write_text("changed")
        with self.assertRaises(ValueError):
            self.call(f"publish {a} maintenance")
        self.assertEqual(self.call("status"), MAINTENANCE)

    def test_unexpected_metadata_is_never_written_through(self):
        a = self.prepare()
        keep = self.root / "keep"
        keep.write_text("original")
        (self.root / "releases" / a / "healthy").symlink_to(keep)
        with self.assertRaises(ValueError):
            self.call(f"publish {a} maintenance")
        self.assertEqual(keep.read_text(), "original")
        self.assertEqual(self.call("status"), MAINTENANCE)

    def test_failed_rollback_restores_serving_version(self):
        self.install("a")
        b = self.install("b")
        self.probe.side_effect = [OSError("timeout"), None]
        with self.assertRaises(OSError):
            self.call("rollback " + b)
        self.assertEqual(self.call("status"), b)

    def test_no_allocation_required_to_restore_after_switch(self):
        a = self.install("a")
        b = self.prepare("b")

        def disk_full(*args):
            if site.current(self.root) == a:
                return
            cannot_create = patch.object(site.tempfile, "TemporaryDirectory", side_effect=OSError("no space"))
            cannot_create.start()
            self.addCleanup(cannot_create.stop)
            raise OSError("no space")

        self.probe.side_effect = disk_full
        with self.assertRaises(OSError):
            self.call(f"publish {b} {a}")
        self.assertEqual(self.call("status"), a)

    def test_foreign_entries_are_not_adopted_or_deleted(self):
        manual = self.root / "shared/assets/core-12345678.wasm"
        manual.write_bytes(b"common")
        with self.assertRaises(ValueError):
            self.prepare()
        self.assertEqual(manual.read_bytes(), b"common")

    def test_cleanup_leaves_unexpected_directories_in_place(self):
        a = self.prepare()
        candidate = self.root / "releases" / a
        unknown = candidate / "healthy"
        unknown.mkdir()
        (unknown / "keep").write_text("manual")
        os.utime(candidate, (1, 1))
        self.prepare("b")
        self.assertTrue((unknown / "keep").exists())

    def test_expired_corrupt_release_does_not_block_future_deployments(self):
        a = self.prepare()
        b = self.prepare("b")
        damaged = self.root / "releases" / a
        extra = self.root / "releases" / b
        (damaged / "release.json").write_text("broken")
        (extra / "public/.user.ini").write_text("manual")
        for folder in (damaged, extra):
            os.utime(folder, (1, 1))
        with patch("sys.stderr", new_callable=io.StringIO) as warnings:
            c = self.install("c")
        self.assertEqual(self.call("status"), c)
        self.assertEqual(warnings.getvalue().count("保留异常版本"), 2)
        self.assertEqual((damaged / "release.json").read_text(), "broken")
        self.assertEqual((extra / "public/.user.ini").read_text(), "manual")

    def test_probe_rejects_broken_static_responses(self):
        files = {name: digest(b"expected") for name in ("index.html", SHARED, "assets/index-aaaaaaaa.js",
                                                        "assets/runner.worker-aaaaaaaa.js")}
        for name, reason in (("index.html", "页面策略"), (SHARED, "类型"),
                             ("assets/index-aaaaaaaa.js", "线上内容"),
                             ("assets/runner.worker-aaaaaaaa.js", "Worker 策略")):
            with self.subTest(name=name), patch.object(site.http.client, "HTTPSConnection") as connect:
                response = connect.return_value.getresponse.return_value
                response.status = 200
                response.read.return_value = b"broken" if "index-" in name else b"expected"
                response.headers.get_content_type.return_value = "text/html"
                response.getheader.return_value = ""
                with self.assertRaisesRegex(ValueError, reason):
                    site.probe_site(ORIGIN, {name: files[name]})
                connect.return_value.close.assert_called_once()

    def test_probe_rejects_partial_or_duplicate_policies_and_stale_entry(self):
        page = ("default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; "
                "script-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; "
                "style-src 'self' 'unsafe-inline'; font-src 'self' data:")
        worker = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'"
        script = "assets/runner.worker-aaaaaaaa.js"
        for name, policies, cache in (
            ("index.html", [page.replace("script-src 'self'; ", "")], "no-cache"),
            ("index.html", [page, "default-src 'none'"], "no-cache"),
            ("index.html", [page], "public, max-age=31536000, immutable"),
            (script, [worker.replace("connect-src 'self'; ", "")], "public, max-age=31536000, immutable"),
            (script, [worker.replace("'self' 'wasm", "'unsafe-eval' 'self' 'wasm")],
             "public, max-age=31536000, immutable"),
        ):
            with self.subTest(policies=policies, cache=cache), patch.object(site.http.client, "HTTPSConnection") as c:
                response = c.return_value.getresponse.return_value
                response.status = 200
                response.read.return_value = b"data"
                response.headers = Message()
                for policy in policies:
                    response.headers["Content-Security-Policy"] = policy
                response.headers["Content-Type"] = "text/javascript" if name == script else "text/html"
                response.headers["Cache-Control"] = cache
                response.headers["X-Content-Type-Options"] = "nosniff"
                response.headers["Referrer-Policy"] = "no-referrer"
                response.headers["ETag"] = '"fixture"'
                response.getheader.return_value = ", ".join(policies)
                with self.assertRaisesRegex(ValueError, "策略|缓存"):
                    site.probe_site(ORIGIN, {name: digest(b"data")})

    def test_grace_from_retirement_and_only_managed_files(self):
        a = self.install("a")
        old = time.time() - 2 * 86400
        retired = self.root / "releases" / a
        os.utime(retired, (old, old))
        b = self.install("b")
        self.install("c")
        worker = self.root / "shared/assets/runner.worker-aaaaaaaa.js"
        self.assertTrue(worker.is_file())
        extra = self.root / "shared/assets/manual-12345678.js"
        extra.write_text("manual")
        copy = self.root / "releases/backup"
        copy.mkdir()
        for path in (retired, self.root / "releases" / b, extra, copy):
            os.utime(path, (old, old))
        self.prepare("d")
        self.assertFalse(retired.exists())
        self.assertFalse(worker.exists())
        self.assertTrue((self.root / SHARED.replace("assets/", "shared/assets/")).is_file())
        self.assertTrue((self.root / "releases" / b).is_dir())
        self.assertTrue(copy.exists())
        self.assertEqual(extra.read_text(), "manual")


class Transfer(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="proto-runner-")
        self.addCleanup(temp.cleanup)
        self.tmp = Path(temp.name).resolve()
        self.repo = Path(__file__).resolve().parents[2]
        self.site = self.tmp / "site"
        for folder in ("releases", "maintenance", "shared/assets"):
            (self.site / folder).mkdir(parents=True)
        (self.site / "maintenance/index.html").write_text("maintenance")
        (self.site / "current").symlink_to("maintenance")
        scripts = self.tmp / ".github/scripts"
        scripts.mkdir(parents=True)
        (scripts / "classify_changes.py").write_text(
            'import os,sys\nassert sys.argv[1:] == ["a"*40, "b"*40]\nprint(os.environ["KIND"])')
        # 用相同的命令入口接收真实字节。替身不解析网络地址、不调用系统 SSH。
        (self.tmp / "ssh").write_text(f"""#!{sys.executable}
import os, sys
from pathlib import Path
from deploy import proto_release as server
assert "StrictHostKeyChecking=yes" in sys.argv and "BatchMode=yes" in sys.argv
assert "IdentitiesOnly=yes" in sys.argv and "GlobalKnownHostsFile=/dev/null" in sys.argv
assert sys.argv[-2] == "proto@host.invalid"
assert "PROTO_SSH_KEY" not in os.environ and "GH_TOKEN" not in os.environ
identity = Path(sys.argv[sys.argv.index("-i")+1])
assert identity.stat().st_mode & 0o777 == 0o600
assert identity.read_text().strip() == "fixture"
known = next(x.split("=",1)[1] for x in sys.argv if x.startswith("UserKnownHostsFile="))
assert Path(known).read_text().strip() == "fixture-host"
command = sys.argv[-1]
with Path("calls").open("a") as log:
    log.write(command.split()[0] + "\\n")
print(server.execute(Path("site").resolve(), "{ORIGIN}", command, sys.stdin.buffer, lambda *args: None))
""")
        (self.tmp / "gh").write_text(f"""#!{sys.executable}
import os, sys
from pathlib import Path
assert "repos/Hub-yang/todo-prototype/git/ref/heads/main" in sys.argv
assert "PROTO_PACK_KEY" not in os.environ and "PROTO_SSH_KEY" not in os.environ
assert os.environ["GH_TOKEN"] == "token-fixture"
changed = Path("calls").exists() and "prepare" in Path("calls").read_text()
print(os.environ["LATER"] if changed else os.environ["MAIN"])
""")
        for name in ("gh", "ssh"):
            (self.tmp / name).chmod(0o700)
        self.handoff = self.tmp / "handoff"
        self.handoff.mkdir()
        subprocess.run(["openssl", "req", "-x509", "-nodes", "-newkey", "rsa:2048", "-keyout", "key",
                        "-out", "cert", "-days", "1", "-subj", "/CN=Temporary"], cwd=self.tmp, check=True,
                       capture_output=True)

    def run_job(self, action, tag="a", success=True, **extra):
        version, data = bundle(tag)
        payload = self.handoff / "proto.cms"
        if action in ("prepare", "auto"):
            subprocess.run(["openssl", "cms", "-encrypt", "-binary", "-aes-256-cbc", "-outform", "DER",
                            "-out", payload, "cert"], cwd=self.tmp, check=True, input=data)
        elif payload.exists():
            payload.unlink()
        calls = self.tmp / "calls"
        calls.write_text("")
        env = dict(PATH=str(self.tmp) + os.pathsep + os.environ["PATH"], PYTHONPATH=str(self.repo),
                   PYTHONDONTWRITEBYTECODE="1", RUNNER_TEMP=str(self.tmp), OPERATION=action,
                   VERSION=version, DIGEST=digest(data), GITHUB_REPOSITORY="Hub-yang/todo-prototype",
                   GITHUB_REF="refs/heads/main", GITHUB_REF_PROTECTED="true", GITHUB_SHA=tag * 40,
                   GITHUB_RUN_ID="100", GITHUB_RUN_ATTEMPT="1", GH_TOKEN="token-fixture",
                   GITHUB_EVENT_NAME="push" if action == "auto" else "workflow_dispatch",
                   PROTO_PACK_KEY=(self.tmp / "key").read_text() if payload.exists() else "",
                   PROTO_SSH_HOST="host.invalid", PROTO_SSH_PORT="2222", PROTO_SSH_USER="proto",
                   PROTO_SSH_KEY="fixture", PROTO_KNOWN_HOSTS="fixture-host",
                   MAIN=tag * 40, LATER=tag * 40, KIND="app")
        proc = subprocess.run(["bash", self.repo / "scripts/publish.sh"], cwd=self.tmp, env={**env, **extra},
                              capture_output=True, text=True, timeout=20)
        self.assertEqual(proc.returncode == 0, success, proc.stdout + proc.stderr)
        self.assertFalse(list(self.tmp.glob("proto-transfer.*")))
        self.assertNotIn("fixture", proc.stdout + proc.stderr)
        return calls.read_text().splitlines()

    def test_manual_publish_then_auto_and_rollback(self):
        self.assertEqual(self.run_job("prepare"), ["status", "prepare"])
        self.assertEqual(site.current(self.site), MAINTENANCE)
        self.assertEqual(self.run_job("publish"), ["status", "publish"])
        self.assertEqual(self.run_job("auto", "b"), ["status", "prepare", "publish"])
        self.assertEqual(self.run_job("rollback", "b"), ["status", "rollback"])
        self.assertEqual(site.current(self.site), bundle()[0])

    def test_rejects_invalid_identity_and_stale_head_before_transfer(self):
        for key, value in (("GITHUB_REF", "refs/heads/dev"), ("GITHUB_RUN_ATTEMPT", "2"),
                           ("GITHUB_REF_PROTECTED", "false"), ("GITHUB_REPOSITORY", "other/project"),
                           ("PROTO_SSH_USER", "root"), ("PROTO_KNOWN_HOSTS", ""),
                           ("PROTO_SSH_HOST", "-ofoo"), ("PROTO_SSH_PORT", "99999"),
                           ("MAIN", "c" * 40), ("VERSION", "not-a-version"), ("DIGEST", "b" * 64)):
            with self.subTest(key=key):
                self.assertEqual(self.run_job("prepare", success=False, **{key: value}), [])

    def test_auto_guard_and_last_second_update(self):
        self.assertEqual(self.run_job("auto", success=False), ["status"])
        self.run_job("prepare")
        self.run_job("publish")
        self.assertEqual(self.run_job("auto", "b", success=False, KIND="review"), ["status"])
        self.assertEqual(self.run_job("auto", "b", success=False, LATER="f" * 40), ["status", "prepare"])
        self.assertEqual(site.current(self.site), bundle()[0])
