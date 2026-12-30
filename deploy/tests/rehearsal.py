"""仅模拟固定的合成站点。没有网络、系统配置、外部命令或正式包入口。"""
import hashlib
import io
import json
import tempfile
from pathlib import Path
from zipfile import BadZipFile, ZipFile

from deploy import studio_gate as gate


def bundle(version, site="proto", invalid=False):
    data = io.BytesIO()
    with ZipFile(data, "w") as archive:
        archive.writestr("site", site)
        archive.writestr("page", version)
        archive.writestr("checksum", hashlib.sha256(b"" if invalid else version.encode()).hexdigest())
    return data.getvalue()


def quota(policy, size, expanded, entries):
    # 测试边界恰好足够，另有 8 KiB 运维保底、4 KiB 他站预留。
    nodes = 2 * entries + 16
    peak = size + 2 * expanded + nodes * 4096
    return dict(package=policy["package"], expanded=policy["expanded"], entries=policy["entries"],
                site_free=peak, site_nodes=nodes, reserve=8192, other=4096, bytes_free=peak + 12288,
                reserve_nodes=2, other_nodes=1, nodes_free=nodes + 3)


class Station:
    def __init__(self, root, policy, first=False):
        gate.require(not any(root.iterdir()), "演练需空目录")
        self.root, self.policy = root, policy
        self.pending = root / "pending"
        self.clock, self.protect_until = 0, 0
        self.samples = []
        self.version = root / "live"
        self.backup = root / "backup"
        self.version.write_text("maintenance" if first else "A")
        self.backup.write_text("maintenance" if first else "Z")
        with gate.volume_lock(root):
            gate.advance(root, 0)

    def generation(self):
        return int((self.root / "generation").read_text())

    def live(self):
        return self.version.read_text()

    def pair(self):
        return [self.live(), self.backup.read_text()]

    def snapshot(self):
        return self.generation(), self.pair()

    def usage(self):
        entries = list(self.root.rglob("*"))
        return sum(p.stat().st_blocks * 512 for p in entries), len(entries)

    def elapse(self, seconds):
        self.clock += seconds

    def check(self, expected):
        gate.require(expected is None or expected == self.generation(), "过期操作")

    def unpack(self, data):
        try:
            with ZipFile(io.BytesIO(data)) as z:
                gate.require(sorted(z.namelist()) == ["checksum", "page", "site"], "清单不符")
                size = sum(e.file_size for e in z.infolist())
                limits = quota(self.policy, len(data), size, 3)
                gate.budget(limits, len(data), size, 3)
                gate.require(z.read("site").decode() == self.policy["site"], "站点不符")
                page = z.read("page")
                gate.require(hashlib.sha256(page).hexdigest().encode() == z.read("checksum"), "摘要不符")
                return page
        except BadZipFile as exc:
            raise ValueError("合成包损坏") from exc

    def install(self, data, interrupt=None, expected=None):
        with gate.volume_lock(self.root):
            self.check(expected)
            gate.require(not any(p.exists() or p.is_symlink()
                                 for p in (self.pending, self.root / "journal")), "待清理")
            gate.require(self.clock >= self.protect_until, "兼容期内")
            page = self.unpack(data)
            self.start = self.usage()
            gate.advance(self.root, self.generation())
            generation = self.generation()
            self.pending.mkdir()
            old = self.live()
            for phase, content in (("upload", data), ("unpack", page)):
                (self.pending / phase).write_bytes(content)
                if interrupt == phase:
                    self.record(old, phase)
                    return
            (self.pending / "unpack").replace(self.version)
            # 入口一旦可见就可能有旧标签，即使随后恢复也要留足兼容期。
            self.protect_until = self.clock + 86400
            if interrupt == "switched":
                self.record(old, interrupt)
                return
            self.backup.write_text(old)
            self.record(old, "complete")
        self.sweep(expected=generation)

    def record(self, old, phase):
        record = dict(generation=self.generation(), old=old, phase=phase, started=self.clock,
                      live=self.live(), directory=self.pending.stat().st_ino, files=identity(self.pending))
        replace_text(self.root / "journal", json.dumps(record))
        self.peak = self.usage()

    def rescue(self, expected=None):
        self.sweep(expected=expected, rescue=True)

    def sweep(self, denied=False, expected=None, rescue=False):
        if expected is None:
            expected = self.generation()
        accepted = self.usage()
        if reconcile(self.root, self.clock, expected=expected, rescue=rescue, denied=denied):
            self.samples.append((self.start, self.peak, accepted, self.usage()))


def replace_text(path, value):
    with tempfile.TemporaryDirectory(dir=path.parent) as tmp:
        staging = Path(tmp) / "value"
        staging.write_text(value)
        staging.replace(path)


def fingerprint(path):
    gate.require(path.name in ("upload", "unpack") and path.is_file() and not path.is_symlink(), "未知对象")
    return [path.stat().st_ino, hashlib.sha256(path.read_bytes()).hexdigest()]


def identity(directory):
    return {p.name: fingerprint(p) for p in directory.iterdir()}


def check_pending(pending, info):
    # 只有完整验过并登记清理阶段，才允许断点续清剩下的同一批文件。
    cleaning = info["phase"] == "cleaning"
    gate.require(not pending.is_symlink(), "目录漂移")
    if cleaning and not pending.exists():
        return {}
    gate.require(pending.is_dir() and pending.stat().st_ino == info["directory"], "目录漂移")
    files = identity(pending)
    if cleaning:
        gate.require(all(info["files"].get(k) == v for k, v in files.items()), "文件漂移")
    else:
        gate.require(files == info["files"], "文件漂移")
    return files


def reconcile(root, now, *, expected, rescue=False, denied=False):
    # 只处理演练的三个固定中断点。不明残留一律保留，普通巡检不能切换版本。
    pending, journal, live = root / "pending", root / "journal", root / "live"
    with gate.volume_lock(root):
        generation = root / "generation"
        gate.require(not denied and not any(p.is_symlink() for p in (pending, journal, live, generation)), "停止清理")
        gate.require(expected == int(generation.read_text()), "过期操作")
        if not pending.exists() and not journal.exists():
            return False
        gate.require(journal.is_file(), "记录不全")
        info = json.loads(journal.read_text())
        gate.require(0 <= now - info["started"] <= 900, "超期，告警停发")
        gate.require(expected == info["generation"], "代次漂移")
        phase = info["phase"]
        gate.require(phase in ("upload", "unpack", "switched", "complete", "restoring", "cleaning"), "未知阶段")
        current = live.read_text()
        gate.require(current == info["live"] or (phase == "restoring" and current == info["old"]), "在役版本漂移")
        files = check_pending(pending, info)
        if phase in ("switched", "restoring"):
            gate.require(rescue, "待恢复")
            if phase == "switched":
                info["phase"] = "restoring"
                replace_text(journal, json.dumps(info))
            if current != info["old"]:
                replace_text(live, info["old"])
            info["live"] = info["old"]
        if phase != "cleaning":
            info["phase"] = "cleaning"
            replace_text(journal, json.dumps(info))
            gate.require(check_pending(pending, info) == files, "文件漂移")
        if pending.exists():
            for name, stamp in files.items():
                p = pending / name
                gate.require(fingerprint(p) == stamp, "文件漂移")
                p.unlink()
            pending.rmdir()
        journal.unlink()
        return True


def batch(sites, healthy, notify):
    for index, site in enumerate(sites):
        ok = healthy(index)
        site.install(bundle("B"), interrupt=None if ok else "switched")
        if not ok:
            site.rescue()
            notify(index)
            return
