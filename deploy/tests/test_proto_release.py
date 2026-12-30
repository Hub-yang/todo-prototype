"""只用本机临时目录、合成数据与模拟时钟。没有服务器或密钥入口。"""
import hashlib
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import rehearsal
from deploy import studio_gate as gate
from rehearsal import Station, batch, bundle, quota

POLICY = json.loads((Path(__file__).resolve().parents[1] / "studio_policy.json").read_text())


def deny_unlink(directory, attempt):
    unlink = Path.unlink
    count = 0

    def interrupt(path, *args, **kwargs):
        nonlocal count
        if path.parent == directory:
            count += 1
            if count == attempt:
                raise PermissionError(path)
        return unlink(path, *args, **kwargs)

    return patch.object(Path, "unlink", interrupt)


class ProtoDrills(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.site = Station(self.root, POLICY)

    def test_d01_pending_does_not_publish(self):
        self.assertEqual(gate.plan("docs", "app"), "checks-only-pending")
        self.assertEqual(gate.plan("docs", "docs"), "checks-only")
        self.assertEqual(gate.plan("app", "review"), "review")
        self.assertEqual(gate.plan("app", "app"), "candidate")

    def test_d02_event_and_permission(self):
        data = b"fixture"
        base, head = "1" * 40, "2" * 40
        ticket = dict(repository="test/fixture", site="proto", environment="production-proto",
                      base=base, before=base, revision=head, generation=1, run=2, artifact=3,
                      workflow=".github/workflows/deploy.yml", event="push", forced=False,
                      ref="refs/heads/main", kind="app", issued=0, expires=86400, attempt=1,
                      digest=hashlib.sha256(data).hexdigest())
        state = dict(repository="test/fixture", site="proto", active=base, latest=head,
                     frozen=False, now=1, data=data)
        gate.check(ticket, ticket.copy(), **state)
        for changes in (dict(event="workflow_dispatch"), dict(event="workflow_run"),
                        dict(event="repository_dispatch"), dict(attempt=2), dict(forced=True),
                        dict(kind="docs"), dict(ref="refs/tags/main"), dict(site="another"),
                        dict(run=True), dict(expires=86401)):
            invalid = {**ticket, **changes}
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                gate.check(invalid, invalid.copy(), **state)
        for changes in (dict(now=86400), dict(frozen=True), dict(latest="3" * 40),
                        dict(data=b"different"), dict(active=head)):
            with self.assertRaises(ValueError):
                gate.check(ticket, ticket.copy(), **{**state, **changes})
        with self.assertRaises(ValueError):
            gate.check(ticket, dict(ticket, artifact=4), **state)

    def test_d03_archive_stays_outside_live_pair(self):
        before = self.site.snapshot()
        for bad in (bundle("B", site="other"), bundle("B", invalid=True), b"broken"):
            with self.assertRaises(ValueError):
                self.site.install(bad)
            self.assertEqual(self.site.snapshot(), before)

    def test_d04_quota_and_exclusion(self):
        limits = quota(POLICY, 512, 4096, 2)
        gate.budget(limits, 512, 4096, 2)
        for key in ("bytes_free", "nodes_free", "site_free", "site_nodes"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                gate.budget({**limits, key: limits[key] - 1}, 512, 4096, 2)
        for key in ("package", "expanded", "entries"):
            with self.assertRaises(ValueError):
                gate.budget({**limits, key: 1}, 512, 4096, 2)
        with gate.volume_lock(self.root):
            with self.assertRaises(BlockingIOError), gate.volume_lock(self.root):
                self.fail("第二个站点不能同时进入共享卷")
        self.site.install(bundle("B"))

    def test_d05_late_operations(self):
        site = self.site
        old = site.generation()
        site.install(bundle("B"))
        before = site.snapshot()
        for action in (lambda: site.install(bundle("C"), expected=old),
                       lambda: site.rescue(old), lambda: site.sweep(expected=old)):
            with self.assertRaisesRegex(ValueError, "过期"):
                action()
            self.assertEqual(before, site.snapshot())

    def test_d05_generation_changes_before_lock(self):
        lock = gate.volume_lock
        for phase in ("upload", "switched"):
            with self.subTest(phase=phase), tempfile.TemporaryDirectory() as tmp:
                site = Station(Path(tmp), POLICY)
                expected = site.generation()

                def next_generation(root):
                    with patch.object(gate, "volume_lock", lock):
                        site.install(bundle("B"), interrupt=phase)
                    return lock(root)

                action = site.rescue if phase == "switched" else site.sweep
                with patch.object(gate, "volume_lock", next_generation), self.assertRaisesRegex(ValueError, "过期"):
                    action(expected=expected)
                self.assertEqual(site.live(), "B" if phase == "switched" else "A")
                self.assertTrue((site.pending / "upload").is_file())
                self.assertTrue((site.root / "journal").is_file())

    def test_d05_install_cleanup_belongs_to_its_generation(self):
        site = self.site
        sweep = site.sweep

        def late_cleanup(*args, **kwargs):
            sweep()
            site.elapse(86400)
            site.install(bundle("C"), interrupt="upload")
            sweep(*args, **kwargs)

        with patch.object(site, "sweep", late_cleanup), self.assertRaisesRegex(ValueError, "过期"):
            site.install(bundle("B"))
        self.assertEqual(site.pair(), ["B", "A"])
        self.assertTrue((site.pending / "upload").is_file())

    def test_d06_recover_and_withdraw(self):
        for first in (True, False):
            with tempfile.TemporaryDirectory() as tmp:
                site = Station(Path(tmp), POLICY, first=first)
                site.install(bundle("B"), interrupt="switched")
                self.assertEqual(site.live(), "B")
                site.rescue()
                self.assertEqual(site.live(), "maintenance" if first else "A")
                self.assertNotIn("B", site.pair())

    def test_d07_third_release(self):
        self.site.install(bundle("B"))
        self.assertEqual(self.site.pair(), ["B", "A"])
        with self.assertRaisesRegex(ValueError, "兼容"):
            self.site.install(bundle("C"))
        self.assertEqual(self.site.pair(), ["B", "A"])
        self.site.elapse(86400)
        self.site.install(bundle("C"))
        self.assertEqual(self.site.pair(), ["C", "B"])

    def test_d07_protect_visible_version_after_rescue(self):
        site = self.site
        site.install(bundle("B"), interrupt="switched")
        site.rescue()
        site.elapse(86399)
        with self.assertRaisesRegex(ValueError, "兼容"):
            site.install(bundle("C"))
        self.assertEqual(site.pair(), ["A", "Z"])
        site.elapse(1)
        site.install(bundle("C"))
        self.assertEqual(site.pair(), ["C", "A"])

    def test_d08_stop_batch(self):
        sites, notified = [], []
        for i in range(3):
            root = self.root / str(i)
            root.mkdir()
            sites.append(Station(root, POLICY))

        def timeout(index):
            notified.append(index)
            raise TimeoutError

        with self.assertRaises(TimeoutError):
            batch(sites, lambda i: i != 1, timeout)
        self.assertEqual(notified, [1])
        self.assertEqual([s.live() for s in sites], ["B", "A", "A"])
        self.assertEqual(sites[2].generation(), 1)

    def test_d09_interrupted_reconciliation(self):
        for phase in ("upload", "unpack", "switched"):
            with self.subTest(phase=phase):
                site = self.site
                site.install(bundle("B"), interrupt=phase)
                self.assertTrue(site.pending.exists())
                # 独立进程只能从磁盘判断，原进程没有提供内存中的任务状态。
                scan = ("from deploy.tests.rehearsal import reconcile; from pathlib import Path; "
                        "import sys; reconcile(Path(sys.argv[1]), int(sys.argv[2]), "
                        "expected=int(sys.argv[3]), rescue=True)")
                subprocess.run([sys.executable, "-B", "-c", scan, str(site.root),
                                str(site.clock + 899), str(site.generation())], check=True)
                self.assertFalse(site.pending.exists())
                self.assertEqual(site.live(), "A")

    def test_d09_live_pair_requires_authorized_recovery(self):
        site = self.site
        site.install(bundle("B"), interrupt="switched")
        with self.assertRaisesRegex(ValueError, "待恢复"):
            site.sweep()
        self.assertEqual(site.live(), "B")
        site.version.write_text("newer")
        with self.assertRaises(ValueError):
            site.rescue()
        self.assertEqual(site.live(), "newer")

    def test_d09_late_inspection(self):
        site = self.site
        site.install(bundle("B"), interrupt="upload")
        site.elapse(901)
        with self.assertRaisesRegex(ValueError, "超期"):
            site.sweep()
        with self.assertRaises(ValueError):
            site.install(bundle("C"))
        self.assertTrue(site.pending.exists())

    def test_d10_replaced_content(self):
        site = self.site
        site.install(bundle("B"), interrupt="upload")
        (site.pending / "upload").write_text("different")
        with self.assertRaises(ValueError):
            site.sweep()
        self.assertEqual((site.pending / "upload").read_text(), "different")

    def test_d10_partial_cleanup_revalidates_remaining_files(self):
        site = self.site
        site.install(bundle("B"), interrupt="unpack")
        with deny_unlink(site.pending, 2), self.assertRaises(PermissionError):
            site.sweep()
        remaining, = site.pending.iterdir()
        data = remaining.read_bytes()
        remaining.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "文件漂移"):
            site.sweep()
        self.assertEqual(remaining.read_bytes(), b"changed")
        remaining.write_bytes(data)
        site.sweep()
        site.sweep()
        self.assertFalse(site.pending.exists())
        self.assertEqual(site.live(), "A")

    def test_d10_cleanup_after_rescue_checks_restored_version(self):
        site = self.site
        site.install(bundle("B"), interrupt="switched")
        with deny_unlink(site.pending, 1), self.assertRaises(PermissionError):
            site.rescue()
        self.assertEqual(site.live(), "A")
        site.version.write_text("newer")
        with self.assertRaisesRegex(ValueError, "在役版本漂移"):
            site.sweep()
        site.version.write_text("A")
        site.sweep()
        self.assertFalse(site.pending.exists())
        self.assertEqual(site.pair(), ["A", "Z"])

    def test_d10_unremoved_journal_blocks_next_install(self):
        site = self.site
        site.install(bundle("B"), interrupt="upload")
        with deny_unlink(site.root, 1), self.assertRaises(PermissionError):
            site.sweep()
        self.assertFalse(site.pending.exists())
        journal = site.root / "journal"
        record = journal.read_bytes()
        with self.assertRaisesRegex(ValueError, "待清理"):
            site.install(bundle("C"))
        self.assertEqual(journal.read_bytes(), record)
        site.sweep()
        self.assertFalse(journal.exists())
        site.install(bundle("C"))
        self.assertEqual(site.pair(), ["C", "A"])

    def test_d10_recovery_interrupted_before_cleanup_record(self):
        site = self.site
        site.install(bundle("B"), interrupt="switched")
        replace = rehearsal.replace_text

        def interrupt(path, text):
            if path.name == "journal" and json.loads(text)["phase"] == "cleaning":
                raise PermissionError(path)
            replace(path, text)

        with patch.object(rehearsal, "replace_text", interrupt), self.assertRaises(PermissionError):
            site.rescue()
        self.assertEqual(site.live(), "A")
        with self.assertRaisesRegex(ValueError, "待恢复"):
            site.sweep()
        site.rescue()
        self.assertEqual(site.pair(), ["A", "Z"])
        self.assertFalse(site.pending.exists())

    def test_d10_new_file_during_cleanup_is_not_owned(self):
        site = self.site
        site.install(bundle("B"), interrupt="upload")
        replace = rehearsal.replace_text
        other = site.pending / "unknown"

        def insert_file(path, text):
            replace(path, text)
            other.write_text("unowned")

        with patch.object(rehearsal, "replace_text", insert_file), self.assertRaisesRegex(ValueError, "未知对象"):
            site.sweep()
        self.assertEqual(other.read_text(), "unowned")
        self.assertTrue((site.pending / "upload").is_file())
        other.unlink()
        site.sweep()
        self.assertFalse(site.pending.exists())

    def test_d10_uncertain_cleanup(self):
        site = self.site
        site.install(bundle("B"), interrupt="upload")
        other = site.pending / "unknown"
        other.write_text("unowned")
        for denied in (True, False):
            with self.assertRaises(ValueError):
                site.sweep(denied=denied)
            self.assertEqual(other.read_text(), "unowned")
            with self.assertRaises(ValueError):
                site.install(bundle("C"))
        other.unlink()
        site.sweep()
        site.sweep()
        self.assertEqual(site.live(), "A")

    def test_d11_no_growth(self):
        site = self.site
        initial = site.usage()
        packages = [bundle(f"{i:02d}") for i in range(30)]
        self.assertEqual(len({len(data) for data in packages}), 1)
        self.assertEqual(len(set(packages)), 30)
        for i, data in enumerate(packages):
            site.elapse(86401)
            old = site.live()
            phase = (None, "switched", "unpack")[i % 3]
            site.install(data, interrupt=phase)
            if phase == "switched":
                site.rescue()
            else:
                site.sweep()
            self.assertEqual(site.live(), old if phase else f"{i:02d}")
            self.assertEqual(site.usage(), initial)
            self.assertFalse(site.pending.exists())
        rows = [(i, 1024) for i in range(30)]
        self.assertEqual(len(gate.retain(rows, 30)), 20)
        self.assertEqual(len(gate.retain([(1, 11 << 20), (2, 11 << 20)], 30)), 1)
        self.assertFalse(gate.retain(rows, 30 + 14 * 86400))
        self.assertEqual(len(site.samples), 30)
        self.assertTrue(all(row[0] == row[-1] == initial for row in site.samples))
        self.assertTrue(all(row[1][0] > initial[0] for row in site.samples))
        print("D11", site.samples[-1], "rounds", len(site.samples))
