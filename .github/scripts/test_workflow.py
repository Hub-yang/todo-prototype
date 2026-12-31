"""实际执行汇总步骤，避免只检查工作流字符串。"""
import hashlib
import json
import os
import re
import subprocess
import tarfile
import tempfile
import textwrap
import unittest
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[1] / "workflows/deploy.yml"
BASE, HEAD = "a" * 40, "b" * 40


def job(name):
    section = WORKFLOW.read_text().split("\n  " + name + ":\n")[1]
    return re.split(r"\n  [\w-]+:\n", section)[0]


class Workflow(unittest.TestCase):
    def check(self, expected, operation="check", **overrides):
        # 只运行原检查的汇总步骤，不执行后续制包和传输。
        gate = job("studio-verify")
        script = textwrap.dedent(gate.split("        run: |\n", 1)[1])
        env = dict(PATH=os.defpath, CLASSIFY="success", VERIFY="success", KIND="app",
                   EVENT="push", REF="refs/heads/main", ATTEMPT="1", FORCED="false",
                   BASE=BASE, HEAD_SHA=HEAD, REVIEWED="", REQUEST="", VERSION="", AUTO="",
                   PROTECTED="true", GITHUB_REPOSITORY="Hub-yang/todo-prototype")
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "output"
            output.touch()
            result = subprocess.run(["bash", "-c", script], env={**env, **overrides,
                                    "GITHUB_OUTPUT": str(output)}, text=True, capture_output=True)
            self.assertEqual(output.read_text().splitlines(),
                             [] if expected == "blocked" else ["operation=" + operation], result.stderr)
        self.assertEqual(result.returncode, int(expected == "blocked"), result.stderr)
        self.assertEqual(result.stdout.strip(), "" if expected == "blocked" else expected)

    def test_first_application_event_only(self):
        self.check("candidate")
        for key, value in (("KIND", "docs"), ("KIND", "review"), ("EVENT", "pull_request"),
                           ("REF", "refs/heads/dev"), ("REF", "refs/tags/main"),
                           ("ATTEMPT", "2"), ("FORCED", "true"), ("FORCED", ""),
                           ("EVENT", "workflow_dispatch"), ("BASE", "0" * 40), ("BASE", HEAD)):
            with self.subTest(key=key, value=value):
                self.check("checks-only", AUTO="true", **{key: value})

    def test_auto_requires_explicit_opt_in(self):
        self.check("candidate", "auto", AUTO="true")
        for key, value in (("AUTO", "TRUE"), ("AUTO", "1"), ("PROTECTED", "false"),
                           ("GITHUB_REPOSITORY", "fork/todo-prototype")):
            self.check("candidate", **{"AUTO": "true", key: value})

    def test_manual_main_only(self):
        dispatch = dict(EVENT="workflow_dispatch", BASE="", KIND="review", AUTO="true")
        version = HEAD + "-123-" + "f" * 64
        self.check("checks-only", **dispatch)
        self.check("checks-only", **dispatch, REQUEST="check")
        self.check("checks-only", "prepare", **dispatch, REQUEST="prepare")
        for action in ("publish", "rollback"):
            self.check("checks-only", action, **dispatch, REQUEST=action, VERSION=version)
            for key, value in (("REF", "refs/heads/dev"), ("REF", "refs/tags/main"),
                               ("ATTEMPT", "2"), ("PROTECTED", "false"),
                               ("GITHUB_REPOSITORY", "other/repo")):
                self.check("checks-only", **dispatch, REQUEST=action, VERSION=version, **{key: value})
            for invalid in ("", HEAD, version + "\nauto", "a;" + version, version.replace("-123-", "-0-")):
                self.check("blocked", **dispatch, REQUEST=action, VERSION=invalid)
        earlier = version.replace(HEAD, BASE)
        self.check("blocked", **dispatch, REQUEST="publish", VERSION=earlier)
        self.check("checks-only", "rollback", **dispatch, REQUEST="rollback", VERSION=earlier)
        self.check("blocked", **dispatch, REQUEST="prepare", VERSION=version)
        self.check("blocked", **dispatch, REQUEST="auto")
        self.check("blocked", **dispatch, REQUEST="prepare", VERIFY="failure")

    def test_incomplete_verification(self):
        for job in ("CLASSIFY", "VERIFY"):
            for status in ("cancelled", "failure", "skipped", ""):
                self.check("blocked", **{job: status})
        self.check("blocked", KIND="unknown")

    def test_exact_review_pair(self):
        for pair in ("", HEAD + ":" + BASE, BASE + ":" + "c" * 40):
            self.check("blocked", KIND="review", EVENT="pull_request", REVIEWED=pair)
        self.check("checks-only", KIND="review", EVENT="pull_request", REVIEWED=BASE + ":" + HEAD)

    def test_private_handoff(self):
        # 实际运行作业中的封包步骤，测试密钥与虚构站点均仅存在于临时目录。
        block = job("package").split("      - id: seal\n")[1].split("\n      - ", 1)[0]
        script = textwrap.dedent(block.split("        run: |\n")[1])
        with tempfile.TemporaryDirectory() as home:
            tmp = Path(home)
            public = tmp / "bundle/public"
            public.mkdir(parents=True)
            (public / "index.html").write_text("example-not-for-preview")
            manifest = tmp / "bundle/release.json"
            manifest.write_text(json.dumps({"commit": HEAD}))
            (tmp / "notes").write_text("private")
            subprocess.run(["openssl", "req", "-x509", "-nodes", "-newkey", "rsa:2048",
                            "-keyout", "key", "-out", "cert", "-days", "1", "-subj", "/CN=Temporary"],
                           cwd=home, capture_output=True, check=True)
            env = dict(PATH=os.environ["PATH"], RUNNER_TEMP=home, GITHUB_SHA=HEAD, GITHUB_RUN_ID="123",
                       GITHUB_OUTPUT=str(tmp / "outputs"), PACK_CERT=(tmp / "cert").read_text())
            subprocess.run(["bash", "-euo", "pipefail", "-c", script], env=env, cwd=home, check=True)
            outputs = dict(line.split("=", 1) for line in (tmp / "outputs").read_text().splitlines())
            self.assertNotIn(b"example-not-for-preview", (tmp / "proto.cms").read_bytes())
            subprocess.run(["openssl", "cms", "-decrypt", "-binary", "-inform", "DER", "-in",
                            "proto.cms", "-inkey", "key", "-out", "opened.tar"], cwd=home, check=True)
            self.assertEqual(outputs["digest"], hashlib.sha256((tmp / "opened.tar").read_bytes()).hexdigest())
            self.assertEqual(outputs["version"], HEAD + "-123-" + hashlib.sha256(manifest.read_bytes()).hexdigest())
            with tarfile.open(tmp / "opened.tar") as archive:
                self.assertEqual(set(archive.getnames()), {"release.json", "public", "public/index.html"})
