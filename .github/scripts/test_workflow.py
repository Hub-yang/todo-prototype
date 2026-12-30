"""实际执行汇总步骤，避免只检查工作流字符串。"""
import os
import subprocess
import textwrap
import unittest
from pathlib import Path

WORKFLOW = Path(__file__).resolve().parents[1] / "workflows/deploy.yml"
BASE, HEAD = "a" * 40, "b" * 40


class Workflow(unittest.TestCase):
    def check(self, expected, **overrides):
        # 模板的最后一个作业只汇总，不拉代码或调用外部服务。
        gate = WORKFLOW.read_text().split("\n  studio-verify:\n")[1]
        script = textwrap.dedent(gate.split("        run: |\n", 1)[1])
        env = dict(PATH=os.defpath, CLASSIFY="success", VERIFY="success", KIND="app",
                   EVENT="push", REF="refs/heads/main", ATTEMPT="1", FORCED="false",
                   BASE=BASE, HEAD_SHA=HEAD, REVIEWED="")
        result = subprocess.run(["bash", "-c", script], env={**env, **overrides},
                                text=True, capture_output=True)
        self.assertEqual(result.returncode, int(expected == "blocked"), result.stderr)
        self.assertEqual(result.stdout.strip(), "" if expected == "blocked" else expected)

    def test_first_application_event_only(self):
        self.check("candidate")
        for key, value in (("KIND", "docs"), ("KIND", "review"), ("EVENT", "pull_request"),
                           ("REF", "refs/heads/dev"), ("REF", "refs/tags/main"),
                           ("ATTEMPT", "2"), ("FORCED", "true"), ("FORCED", ""),
                           ("EVENT", "workflow_dispatch"), ("BASE", "0" * 40), ("BASE", HEAD)):
            with self.subTest(key=key, value=value):
                self.check("checks-only", **{key: value})

    def test_incomplete_verification(self):
        for job in ("CLASSIFY", "VERIFY"):
            for status in ("cancelled", "failure", "skipped", ""):
                self.check("blocked", **{job: status})
        self.check("blocked", KIND="unknown")

    def test_exact_review_pair(self):
        for pair in ("", HEAD + ":" + BASE, BASE + ":" + "c" * 40):
            self.check("blocked", KIND="review", EVENT="pull_request", REVIEWED=pair)
        self.check("checks-only", KIND="review", EVENT="pull_request", REVIEWED=BASE + ":" + HEAD)
