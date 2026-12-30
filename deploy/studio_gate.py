"""静态站接收前检查。approved 与 limits 须由可信控制端提供，不从来包获取。"""
import fcntl
import hashlib
import os
import re
import tempfile
from pathlib import Path
from contextlib import contextmanager


def require(condition, message):
    if not condition:
        raise ValueError(message)


@contextmanager
def volume_lock(directory):
    # 所有使用同一卷的适配器必须使用相同管理目录。
    require(directory.is_dir() and not directory.is_symlink(), "共享锁目录无效")
    fd = os.open(directory / "studio-volume.lock", os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as stream:
        fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def advance(work, expected=None):
    # 在站点锁内消费代次。失败时允许跳号，禁止用旧许可重试。
    path = work / "generation"
    require(not path.is_symlink(), "代次文件异常")
    require(not (work / "initialized").is_symlink(), "初始化记录异常")
    if not path.exists():
        require(not (work / "initialized").exists(), "代次丢失，停止接收")
        current = 0
    else:
        current = int(path.read_text())
        require(current > 0 and (work / "initialized").is_file(), "代次状态异常")
    require(expected is None or current == expected, "过期许可")
    if current == 0:
        (work / "initialized").touch(exist_ok=False)
    with tempfile.TemporaryDirectory(dir=work) as tmp:
        candidate = Path(tmp) / "value"
        with candidate.open("w") as f:
            f.write(str(current + 1))
            f.flush()
            os.fsync(f.fileno())
        candidate.replace(path)


def budget(limits, size, expanded, entries):
    fields = set("package expanded entries bytes_free nodes_free reserve reserve_nodes other other_nodes site_free site_nodes".split())
    require(set(limits) == fields and all(type(v) is int and v >= 0 for v in limits.values()),
            "额度缺失或无效")
    for key, actual in (("package", size), ("expanded", expanded), ("entries", entries)):
        require(0 < actual <= limits[key], "包体或展开上限不足")
    # 同时预留解包、恢复与元数据空间。调用方先扣除已有版本、兼容资产和记录。
    peak = size + 2 * expanded + (2 * entries + 16) * 4096
    nodes = 2 * entries + 16
    require(peak <= min(limits["site_free"], limits["bytes_free"] - limits["other"] - limits["reserve"]),
            "共享卷或站点空间不足")
    require(nodes <= min(limits["site_nodes"], limits["nodes_free"] - limits["other_nodes"] - limits["reserve_nodes"]),
            "文件节点不足")


def check(request, approved, *, repository, site, active, latest, frozen, now, data):
    fields = set("repository site environment base revision digest generation run artifact attempt ref event kind issued expires before forced workflow".split())
    require(type(request) is dict and type(approved) is dict and set(request) == set(approved) == fields,
            "缺少同版批准")
    require(all(type(approved[k]) is type(v) and approved[k] == v for k, v in request.items()), "批准不匹配")
    for k in ("run", "artifact", "attempt", "issued", "expires", "generation"):
        require(type(request[k]) is int and request[k] >= 0, "绑定字段非法")
    require(frozen is False and request["run"] > 0 and request["artifact"] > 0, "冻结或来源缺失")
    require(request["repository"] == repository and request["site"] == site and request["environment"] == "production-" + site, "非本站")
    require(request["ref"] == "refs/heads/main" and request["event"] == "push" and
            request["attempt"] == 1 and request["kind"] == "app", "非正式候选")
    require(request["forced"] is False and request["workflow"] == ".github/workflows/deploy.yml" and
            isinstance(request["before"], str) and re.fullmatch("[a-f0-9]{40}", request["before"])
            and request["before"] not in {"0" * 40, latest}, "推送基线或来源异常")
    require(request["issued"] <= now < request["expires"] <= request["issued"] + 86400, "超出有效期")
    require(request["base"] == active and request["revision"] == latest != active and
            isinstance(latest, str) and re.fullmatch("[a-f0-9]{40}", latest), "在役或候选已变化")
    require(request["digest"] == hashlib.sha256(data).hexdigest(), "内容不符")


def retain(rows, now):
    # 只计算可保留的发布记录，不对外部目录执行删除。
    result, total = [], 0
    for timestamp, size in sorted(rows, reverse=True):
        require(type(timestamp) is int and 0 <= timestamp <= now and type(size) is int and size > 0,
                "发布记录异常")
        if now - timestamp >= 14 * 86400 or len(result) >= 20 or total + size > 20 << 20:
            break
        total += size
        result.append((timestamp, size))
    return result


def ready(settings):
    # 仅作接入演练，不从外部读取平台配置，也不据此授予写权。
    fields = set(("check_seen negative_test verified_source up_to_date no_bypass pr_required "
                  "no_force no_delete old_writers_revoked no_inflight recovery_tested main_only "
                  "owner_review self_review_allowed protected_site sync_conflict_resolved").split())
    return set(settings) == fields and all(v is True for v in settings.values())


def plan(event_kind, since_active):
    # 在役差异必须由可信台账提供。文档提交不能顺带发布上次遗漏的应用。
    if event_kind == "docs":
        return "checks-only" if since_active == "docs" else "checks-only-pending"
    if event_kind == since_active == "app":
        return "candidate"
    return "review"
