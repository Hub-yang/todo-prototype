"""只在临时 Git 历史内验证事件，避免改动真实工作区。"""
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from classify_changes import classify, classify_push


class Changes(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name)
        env = patch.dict(os.environ)
        env.start()
        self.addCleanup(env.stop)
        for key in list(os.environ):
            if key.startswith("GIT_"):
                del os.environ[key]
        self.git("init", "-q")
        self.base = self.revision({"src/main.ts": "old", ".docs/README.md": "v1"})

    def git(self, *args):
        return subprocess.check_output([
            "git", "-c", "core.hooksPath=/dev/null", "-c", "user.name=Test",
            "-c", "user.email=test@example.invalid", *args,
        ], cwd=self.repo, text=True).strip()

    def revision(self, edits, parent=None):
        for name, body in edits.items():
            path = self.repo / name
            path.parent.mkdir(exist_ok=True, parents=True)
            if body is None:
                path.unlink()
            else:
                path.write_text(body)
        self.git("add", "-A")
        parents = ["-p", parent] if parent else []
        sha = self.git("commit-tree", self.git("write-tree"), *parents, "-m", "fixture")
        self.git("update-ref", "HEAD", sha)
        return sha

    def check(self, expected, edits):
        head = self.revision(edits, self.base)
        self.assertEqual(classify_push(self.base, head, self.repo), expected)
        return head

    def test_display(self):
        self.check("docs", {".docs/README.md": "v2", ".docs/progress.md": "update"})

    def test_application(self):
        self.check("app", {"index.html": "html", "src/main.ts": None,
                           "src/components/canvas/StudioCard.vue": "component", "public/favicon.png": "icon"})

    def test_reviewed_inputs(self):
        self.check("app", {"src/runtime/runner.worker.ts": "worker",
                           "src/examples/generated.json": "{}", "src/pages/s/[id].vue": "page"})

    def test_control_paths(self):
        for path in ("src/core/__tests__/data.ts", "src/core/m.test.ts", "src/a.spec.ts",
                     "src/a.bench.ts", "src/auto-imports.d.ts", "src/x/vite.config.ts",
                     "src/x/package.json", "src/x/.env", "public/config.js",
                     "public/vendor/package.json", "src/x/unknown.bin", "src/unapproved.ts", "src/.hidden/page.ts",
                     "src/a\\b.ts", "src/test\nname.ts", "scripts/build-release.mjs",
                     ".github/workflows/deploy.yml", "pnpm-lock.yaml", ".docs/new.md",
                     ".docs/reviews/release-tests/run.sh", "deploy/studio_policy.json"):
            with self.subTest(path=path):
                sha = self.revision({path: "changed"}, self.base)
                self.assertEqual(classify_push(self.base, sha, self.repo), "review")
                (self.repo / path).unlink()

    def test_cross_class_rename_and_mixed_push(self):
        self.check("review", {".docs/README.md": None, "src/main.ts": "v1"})
        self.check("review", {".docs/README.md": "v2", "src/main.ts": "new"})

    def test_modes_and_symlinks(self):
        self.git("update-index", "--chmod=+x", "src/main.ts")
        self.assertEqual(classify(self.base, self.git("write-tree"), self.repo), "review")
        (self.repo / "src/link.ts").symlink_to("main.ts")
        self.check("review", {})

    def test_full_range(self):
        first = self.check("review", {"vite.config.ts": "review"})
        head = self.revision({"src/main.ts": "new"}, first)
        self.assertEqual(classify_push(first, head, self.repo), "app")
        self.assertEqual(classify_push(self.base, head, self.repo), "review")

    def test_incomplete_baselines(self):
        head = self.check("app", {"src/main.ts": "new"})
        for invalid in ("", "0" * 40, "f" * 40, self.base[:7], head):
            self.assertEqual(classify_push(invalid, head, self.repo), "review")
        other = self.revision({"src/main.ts": "other"})
        self.assertEqual(classify_push(head, other, self.repo), "review")
        self.assertEqual(classify_push(self.base, head, self.repo), "review")

    def test_truncated_git_output(self):
        for raw in (b"", b"meta\0", b":100644 100644 a b M\0src/main.ts",
                    b"bad\0src/main.ts\0"):
            with patch("classify_changes.git", return_value=raw):
                self.assertEqual(classify("a", "b", self.repo), "review")
