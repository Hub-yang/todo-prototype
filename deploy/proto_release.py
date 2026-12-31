"""本站专用的 SSH 强制命令。安装在站点之外，服务目录与 HTTPS 源由管理员指定。"""
import fcntl
import hashlib
import http.client
import io
import json
import os
import re
import shutil
import signal
import sys
import tarfile
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path

ROOT = Path("/www/wwwroot/todo-prototype")
VERSION = re.compile(r"[a-f0-9]{40}-[1-9][0-9]{0,19}-[a-f0-9]{64}")
HASH = re.compile(r"[a-f0-9]{64}")
ASSET = re.compile(r"assets/[\w.-]+-[\w-]{8}\.(js|css|wasm)", re.ASCII)
WORKER = re.compile(r"assets/runner\.worker-[\w-]{8}\.js", re.ASCII)
FIXED = {"index.html", "apple-touch-icon.png", "favicon.png", "og-proto.png",
         "third-party.txt", "phosphor-license.txt", "worker-licenses.txt"}
MIME = {"js": "text/javascript", "css": "text/css", "wasm": "application/wasm",
        "html": "text/html", "png": "image/png", "txt": "text/plain"}
# 受限入口独立部署。集成测试把这里的契约同实际 Nginx 响应及预览服务逐文件对照。
PAGE_POLICY = ("default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; "
               "script-src 'self'; worker-src 'self'; connect-src 'self'; img-src 'self' data: blob:; "
               "style-src 'self' 'unsafe-inline'; font-src 'self' data:")
WORKER_POLICY = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'none'"
LIMIT = 16 * 1024 * 1024
GRACE = 24 * 3600


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def regular(path):
    require(not path.is_symlink() and path.is_file(), "文件缺失或含链接")
    return path.read_bytes()


def directory(path):
    require(not path.is_symlink() and path.is_dir(), "站点目录缺失或含链接")
    return path


@contextmanager
def site_lock(root):
    fd = os.open(root / ".release.lock", os.O_WRONLY | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def current(root):
    target = os.readlink(root / "current")
    if target == "maintenance":
        return target
    match = re.fullmatch(r"releases/([^/]+)/public", target)
    require(match and VERSION.fullmatch(match[1]), "在役链接异常")
    return match[1]


def verify(folder, version, origin):
    raw = regular(folder / "release.json")
    commit, _, digest = version.split("-")
    require(sha(raw) == digest, "清单摘要不符")
    manifest = json.loads(raw)
    require(manifest["commit"] == commit and manifest["origin"] == origin
            and manifest["dirty"] is False, "提交、站点或工作区不符")
    files = manifest["files"]
    require(isinstance(files, dict) and FIXED <= files.keys() and len(files) <= 256,
            "清单不完整或超限")
    assets = files.keys() - FIXED
    require(all(ASSET.fullmatch(name) for name in assets) and any(map(WORKER.fullmatch, assets))
            and any(name.endswith(".wasm") for name in assets), "资源清单无效")
    public = directory(folder / "public")
    static = directory(public / "assets")
    require({p.name for p in public.iterdir()} == FIXED | {"assets"}
            and {"assets/" + p.name for p in static.iterdir()} == assets, "文件列表不符")
    for name, expected in files.items():
        data = regular(public / name)
        require(data and sha(data) == expected, "文件摘要不符")
    return files


def unpack(data, folder):
    # 不调用 extractall，不采纳包内权限、链接或任意路径。
    (folder / "public/assets").mkdir(parents=True)
    seen = set()
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:") as tar:
        for item in tar:
            name = item.name
            require(name not in seen and len(seen) < 259, "重复文件或文件数超限")
            seen.add(name)
            if item.isdir() and name in ("public", "public/assets"):
                continue
            require(item.type in (tarfile.REGTYPE, tarfile.AREGTYPE) and not item.sparse
                    and 0 < item.size <= LIMIT, "非法条目")
            if name != "release.json":
                path = name.removeprefix("public/")
                require(name != path and (path in FIXED or ASSET.fullmatch(path)), "非法路径")
            with (folder / name).open("xb") as output:
                output.write(tar.extractfile(item).read())


def previous(root, version):
    if version == "maintenance":
        return version
    folder = directory(root / "releases" / version)
    base = regular(folder / "base").decode()
    require(base == "maintenance" or VERSION.fullmatch(base), "前一版本异常")
    return base


def collect(root, active, origin):
    # 退役时刷新目录时间。共享文件只删本工具建立的最后一对硬链接。
    keep = {active, previous(root, active)}
    for folder in (root / "releases").iterdir():
        if folder.name in keep or not VERSION.fullmatch(folder.name) or folder.is_symlink():
            continue
        if not folder.is_dir() or folder.stat().st_mtime > time.time() - GRACE:
            continue
        entries = {p.name for p in folder.iterdir()}
        if not {"base", "public", "release.json"} <= entries:
            continue
        if entries - {"base", "public", "release.json", "started", "healthy"}:
            continue
        if any(p.is_symlink() or (p.name != "public" and not p.is_file()) for p in folder.iterdir()):
            continue
        try:
            previous(root, folder.name)
            files = verify(folder, folder.name, origin)
        except (ValueError, TypeError, KeyError, OSError):
            # 限无引用的过期目录。清单异常时不尝试推断哪些文件属于本站。
            print(f"保留异常版本 {folder.name}，请单独核查", file=sys.stderr)
            continue
        for name in files.keys() - FIXED:
            shared = root / "shared" / name
            if shared.is_file() and not shared.is_symlink() and shared.stat().st_nlink == 2:
                if shared.samefile(folder / "public" / name):
                    shared.unlink()
        shutil.rmtree(folder)


def shared_exists(root, name, digest):
    shared = root / "shared" / name
    if not os.path.lexists(shared):
        return False
    require(sha(regular(shared)) == digest, "同名资源冲突")
    # 只复用与已发布目录确实共用同一文件的资源，不能接管同名手工文件。
    for release in (root / "releases").iterdir():
        if not VERSION.fullmatch(release.name) or release.is_symlink() or not (release / "started").is_file():
            continue
        source = release / "public" / name
        if source.resolve() == source and source.is_file() and shared.samefile(source):
            return True
    raise ValueError("同名资源的归属不明")


def stamp_fixed_files(root, folder):
    # Nginx 的 ETag 只有秒级时间和长度。同秒等长更新应返回新内容，回退仍保留旧 ETag。
    used = {int((root / "maintenance/index.html").stat().st_mtime)}
    for release in (root / "releases").iterdir():
        if VERSION.fullmatch(release.name) and not release.is_symlink():
            page = release / "public/index.html"
            if not page.parent.is_symlink() and not page.is_symlink() and page.is_file():
                used.add(int(page.stat().st_mtime))
    stamp = int(time.time())
    while stamp in used:
        stamp -= 1
    for name in FIXED:
        os.utime(folder / "public" / name, (stamp, stamp))


def prepare(root, active, version, origin, stream, digest):
    dest = root / "releases" / version
    require(not os.path.lexists(dest), "版本已存在")
    data = stream.read(LIMIT + 1)
    require(0 < len(data) <= LIMIT and sha(data) == digest, "包体超限或传输摘要不符")
    collect(root, active, origin)
    require(shutil.disk_usage(root).free >= 2 * len(data) + 64 * 1024 * 1024, "可用空间不足")
    with tempfile.TemporaryDirectory(dir=root / "releases") as tmp:
        folder = Path(tmp) / "candidate"
        unpack(data, folder)
        files = verify(folder, version, origin)
        for name in files.keys() - FIXED:
            shared_exists(root, name, files[name])
        stamp_fixed_files(root, folder)
        (folder / "base").write_text(active)
        folder.rename(dest)


@contextmanager
def switch(root, expected, target, check_restored):
    path = "maintenance" if target == "maintenance" else f"releases/{target}/public"
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        link = Path(tmp) / "next"
        link.symlink_to(path)
        # 若切换后空间耗尽，恢复时也只需要一次重命名。
        backup = Path(tmp) / "previous"
        backup.symlink_to(os.readlink(root / "current"))
        require(current(root) == expected, "在役版本已变化")
        link.replace(root / "current")
        try:
            if expected != "maintenance":
                os.utime(root / "releases" / expected, None)
            yield
            require(current(root) == target, "探测期间有其他切换")
        except BaseException:
            if current(root) == target:
                backup.replace(root / "current")
                try:
                    check_restored()
                except Exception as error:
                    raise RuntimeError("回退后原站点校验仍失败，请核对本站文件与响应") from error
                finally:
                    # 即使探测失败，刚撤下的版本也可能已被浏览器打开。
                    if target != "maintenance":
                        os.utime(root / "releases" / target, None)
            raise


def serving_files(root, version, origin):
    if version == "maintenance":
        return {"index.html": sha(regular(directory(root / "maintenance") / "index.html"))}
    return verify(directory(root / "releases" / version), version, origin)


def link_assets(root, version, files, origin):
    active = current(root)
    active_files = None
    for name in files.keys() - FIXED:
        shared = root / "shared" / name
        local = root / "releases" / version / "public" / name
        if not shared_exists(root, name, files[name]):
            # 先用在役文件补链，避免切换前中断后，回收候选时带走仍在使用的资源。
            source = root / "releases" / active / "public" / name
            if active == "maintenance" or active == version or not os.path.lexists(source):
                os.link(local, shared)
                continue
            if active_files is None:
                active_files = serving_files(root, active, origin)
            require(active_files.get(name) == files[name], "在役资源冲突")
            os.link(source, shared)
        if not local.samefile(shared):
            # 同摘要不代表同一文件。版本目录与共享目录必须保留同一个硬链接引用。
            with tempfile.TemporaryDirectory(dir=root) as tmp:
                link = Path(tmp) / "shared"
                os.link(shared, link)
                link.replace(local)


def activate(root, active, target, origin, probe, rollback):
    def check_restored():
        restored = serving_files(root, active, origin)
        link_assets(root, active, restored, origin)
        probe(origin, restored)

    files = serving_files(root, target, origin)
    if target != "maintenance":
        folder = root / "releases" / target
        if rollback:
            require(regular(folder / "healthy") == b"ok", "回退目标未通过验收")
        else:
            require(previous(root, target) == active
                    and {p.name for p in folder.iterdir()} == {"base", "release.json", "public"},
                    "准备时的在役版本已变化或候选已使用")
            (folder / "started").touch(exist_ok=False)
        link_assets(root, target, files, origin)
    with switch(root, active, target, check_restored):
        probe(origin, files)
        if not rollback:
            with (folder / "healthy").open("xb") as marker:
                marker.write(b"ok")


def verify_headers(name, headers):
    if name == "index.html":
        require(headers.get_all("Content-Security-Policy") == [PAGE_POLICY], "页面策略异常")
    if WORKER.fullmatch(name):
        require(headers.get_all("Content-Security-Policy") == [WORKER_POLICY], "Worker 策略异常")
    require(headers.get_content_type() == MIME[name.rsplit(".", 1)[1]], "响应类型异常")
    cache = "public, max-age=31536000, immutable" if name.startswith("assets/") else "no-cache"
    require(headers.get_all("Cache-Control") == [cache] and headers.get("ETag"), "缓存策略异常")
    require(headers.get_all("X-Content-Type-Options") == ["nosniff"]
            and headers.get_all("Referrer-Policy") == ["no-referrer"], "响应策略异常")


def probe_site(origin, files):
    # 在站点锁内复用连接检查同一版文件，避免首页正常但动态模块或实验引擎损坏。
    deadline = time.monotonic() + 45
    conn = http.client.HTTPSConnection(origin.removeprefix("https://"), timeout=5)
    try:
        for name, expected in files.items():
            require(time.monotonic() < deadline, "探测超时")
            path = "/" if name == "index.html" else "/" + name
            conn.request("GET", path, headers={"Cache-Control": "no-cache"})
            res = conn.getresponse()
            require(res.status == 200 and sha(res.read(LIMIT + 1)) == expected, "线上内容不符")
            verify_headers(name, res.headers)
    finally:
        conn.close()


def execute(root, origin, command, stream, probe=probe_site):
    require(re.fullmatch(r"https://[a-z0-9.-]+(?::[1-9][0-9]{0,4})?", origin), "站点源配置错误")
    require(root.resolve() == root, "目录不能通过软链接转入")
    args = command.split(" ")
    with site_lock(directory(root)):
        for part in ("releases", "shared", "shared/assets", "maintenance"):
            directory(root / part)
        active = current(root)
        if command == "status":
            return active
        require(len(args) >= 2 and VERSION.fullmatch(args[1]), "非法操作或版本")
        op, version = args[:2]
        if op == "rollback":
            require(len(args) == 2 and version == active, "回退版本已过期")
            activate(root, active, previous(root, active), origin, probe, True)
        else:
            require(len(args) >= 3 and args[2] == active and version != active, "在役版本已变化")
            if active != "maintenance":
                require(regular(directory(root / "releases" / active) / "healthy") == b"ok", "在役版本未验收")
            if op == "prepare":
                require(len(args) == 4 and HASH.fullmatch(args[3]), "缺少传输摘要")
                prepare(root, active, version, origin, stream, args[3])
            else:
                require(op == "publish" and len(args) == 3, "操作无效")
                activate(root, active, version, origin, probe, False)
        return current(root)


if __name__ == "__main__":
    require(os.geteuid() != 0 and len(sys.argv) == 2, "仅允许本站普通用户")
    os.umask(0o022)
    # SSH 断开后也要做完在途的切换探测与失败回退。
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    print(execute(ROOT, sys.argv[1], os.environ["SSH_ORIGINAL_COMMAND"], sys.stdin.buffer))
