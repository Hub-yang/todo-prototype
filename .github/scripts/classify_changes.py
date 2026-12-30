"""仅标记本次 Git 事件类型，不授予发布权限。"""
import json
import re
import subprocess
import sys
from pathlib import Path

POLICY = Path(__file__).resolve().parents[2] / "deploy/studio_policy.json"
policy = json.loads(POLICY.read_text(encoding="utf-8"))
DISPLAY = frozenset(name.encode() for name in policy["display"])
INPUTS = frozenset(name.encode() for name in policy["inputs"])
RAW = re.compile(rb":(100644|000000) (100644|000000) [0-9a-f]{40} [0-9a-f]{40} [ADM]")


def git(repo, *args):
    return subprocess.check_output(["git", *args], cwd=repo, stderr=subprocess.DEVNULL)


def classify(before, after, repo):
    # 按删除和新增分别核对改名两端。空区间、非普通文件和混合类别都需要复核。
    raw = git(repo, "diff", "--raw", "-z", "--no-abbrev", "--no-ext-diff",
              "--no-renames", "--ignore-submodules=none", before, after, "--")
    if not raw or not raw.endswith(b"\0"):
        return "review"
    parts = raw[:-1].split(b"\0")
    if len(parts) % 2 or not all(RAW.fullmatch(meta) for meta in parts[::2]):
        return "review"
    paths = set(parts[1::2])
    if paths <= DISPLAY:
        return "docs"
    if paths <= INPUTS:
        return "app"
    return "review"


def classify_push(before, after, repo):
    if not all(re.fullmatch("[0-9a-f]{40}", ref) and ref != "0" * 40
               for ref in (before, after)):
        return "review"
    try:
        if git(repo, "rev-parse", "--verify", "HEAD").strip().decode() != after:
            return "review"
        git(repo, "merge-base", "--is-ancestor", before, after)
        return classify(before, after, repo)
    except (OSError, subprocess.CalledProcessError):
        return "review"


if __name__ == "__main__":
    print(classify_push(sys.argv[1], sys.argv[2], Path.cwd()))
