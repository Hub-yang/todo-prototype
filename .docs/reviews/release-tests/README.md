# 本地生产包验收

从仓库根目录运行，先看[V1 计划](../../plans/2026-12-30-v1-release.md)和[V1 验收报告](../2026-12-30-v1-release.md)。历史基线见[专项验收](../2026-12-29-release-acceptance.md)。脚本使用独立的 Playwright 安装、系统 Chrome 和 Playwright 的 Firefox、WebKit。每个文件启动全新无头上下文。不要指向线上服务。只对本仓库审核过的内置案例做原生对照，自由实验始终通过应用的 Worker。

## 准备与执行

使用 Node.js 26，本轮实测 26.15.1。CLI 需要类型擦除及 `import.meta.main`。仓库依赖按现有锁文件安装。以下示例在独立临时目录内准备工具，需先具备下载内核和无头浏览器验证授权。

```sh
export PW_ROOT="$(mktemp -d)"
export PLAYWRIGHT_BROWSERS_PATH="$PW_ROOT/b"
printf '%s\n' '{"private":true}' > "$PW_ROOT/package.json"
pnpm --dir "$PW_ROOT" add playwright@1.66.0
pnpm --dir "$PW_ROOT" exec playwright install firefox webkit

pnpm test --run --maxWorkers=2
pnpm typecheck
pnpm lint
git diff --check
pnpm exec vitest bench --run src/core/__tests__/history.bench.ts
```

### V1 候选包

先准备上面的独立内核。请将下面的命令放到单独的 sh 脚本中从仓库根目录运行，整轮至少 30 分钟。脚本以本地构建为默认，正式地址验证应与该构建配置保持一致。

```sh
set -e
unset VITE_SITE_ORIGIN
export OUT="$PW_ROOT/candidate-1" PORT=4392
suite=.docs/reviews/release-tests
pnpm release:local "$OUT"
pnpm release:check "$OUT"
node scripts/preview-release.mjs "$OUT" "$PORT" > "$OUT/preview.log" 2>&1 &
preview=$!
trap 'kill "$preview" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$preview"
node "$suite/headers.mjs"
for engine in chromium firefox webkit; do
  node "$suite/brand.mjs" "$engine"
done
sh "$suite/run.sh"
```

结束时由 trap 关闭服务。OUT 还会产生截图和日志，需保留独立、未污染的候选目录供交付，不能把测试目录整体打包。

- [headers.mjs](headers.mjs) 逐文件比对 SHA-256、类型、缓存、CSP 和 304，额外验证缺资源返回 404。[brand.mjs](brand.mjs) 每个内核 5 项，核对首页、旧课、案例、实验及图标缩略图。两项在全量脚本之外执行。
- [https.mjs](https.mjs) 单独在回环地址启动临时 HTTPS，逐内核使用空白的独立资料目录。用测试用证书和对应私钥设置 CERT 及 KEY，证书需含 127.0.0.1 的 IP 地址。执行 `node .docs/reviews/release-tests/https.mjs chromium`，再分别替换为 firefox 和 webkit。只核对本机操作、请求和缓存，不修改系统信任。测试结束删除临时证书与私钥。
- [switch.mjs](switch.mjs) 需要 PREVIOUS、OUT 分别指向含 release.json 与 dist 的旧、新目录。两版应有不同的实验模块和 Worker 哈希。逐内核运行 `node .docs/reviews/release-tests/switch.mjs chromium` 等，核对入口重验证、旧页懒加载、草稿、回退和再次切换。这两项不接收外部目标。

每个内核的套件日志、分项 result.json 和截图位于 OUT。summary.json 汇总版本、入口哈希、失败、控制台、计时和长测样本。输出存在缺项、浏览器异常或命令失败时本轮失败。人工检查 images 和 motion 的拼图及异常原图。只复查单项可在独立副本下执行 `node .docs/reviews/release-tests/rapid.mjs webkit`。修复后用新 OUT、PORT 完整重跑，保留首错。清理仅限本任务创建且无需保留的临时目录。

复核控制台时同时查看 `verifiedPreloads`。对 WebKit 案例重载时已定位的模块预加载提示，脚本要求有实际案例图、唯一预加载链接和同一 URL 随后的脚本使用记录，且未重复下载正文。证据不完整仍计为失败。

## 用例定位

完整编号为内核、套件和 result.json 中的 id，文件内每项给出前置状态、操作及断言。每内核 700 个测试项，三内核合计 2100 个。一个测试项可含多次操作和断言。

| 套件 | 每内核 | 检查内容 |
|---|---:|---|
| control | 1 | 观测校准、路径变化、旧步骤、故意越界与资源失败 |
| teaching | 301 | 39 个旧地址、45 个教学帧、180 组查询、37 组末帧动画 |
| flows | 52 | 三演示、13 课、导航、设置、画布、分享、PNG |
| interaction | 16 | 焦点、前进后退、版本、跟随、自选、路径、播放、拖动与抽屉 |
| lab、lifecycle | 34 + 7 | 语法、对象语义、草稿、替换、键盘、错误、停止、过期任务与释放 |
| limits、environment | 28 + 6 | 访问边界、容量、资源拒绝、超时、缓存与恢复 |
| screens、images | 90 + 2 | 10 个视口、卡片与边、按钮、弹窗，以及 110 张界面图和 8 张下载图解码 |
| motion | 3 | 连续画面、播放打断、减少动效 |
| boundaries、export-detail | 20 + 4 | 错误定位、分层返回、触摸焦点、导出副本、取消与失败重试 |
| rapid、input | 2 + 5 | 快速按键、连续切换、中文插入、旋转和缩放等效视口 |
| navigation、stack | 7 + 15 | 组合返回、重复切换、同页深链和混合历史下的前进后退，冷启动与重建后的递归超限及恢复 |
| first-paint | 18 | 第三轮新增桌面、竖屏、短横屏各 6 次案例切换，逐帧检查节点、连线和视口 |
| performance | 9 | 预热后分项计时与阈值，5000 帧两种负载 |
| overviews | 12 | D2 和全景专注切换、收放侧栏、窗口变化、拖出重置、缩放裁剪与两种 PNG 内容 |
| soak | 68 | 60 轮固定循环、7 次采样、时长和动作数检查 |

复制通过隔离替身验证成功与拒绝，不改用户剪贴板。文本插入不依赖操作系统剪贴板。视口、DPR、触摸与组合输入均为浏览器层模拟。浏览器运行时限额优先，长程序总耗时不等同于 VM 执行时间。故障套件自行启动只服务本轮 dist 的临时回环服务。
