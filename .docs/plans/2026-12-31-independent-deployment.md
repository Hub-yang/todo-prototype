# Proto 个人独立部署计划

> 2026-12-31 · 仅第 1 步已完成本地验收，保留当时的实施依据和实测记录。第 2～4 步已暂停，不再按此稿接入 Cloudflare。当前方向见[个人服务器部署计划](2026-12-31-baota-deployment.md)。

**目标**　先让读者通过一个独立 HTTPS 地址使用完整的原型链教学站。日常只需准备一个版本、预览、确认发布。首次能够撤下，更新能够退回上一个健康版本。

**方案**　保留个人仓 `Hub-yang/todo-prototype`。用个人 Cloudflare 账户的 [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/get-started/) 托管静态文件，先用平台分配的 [workers.dev 地址](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) 作为个人项目临时入口。本机构建一次，用 Wrangler 上传版本，验证后按版本 ID 发布。无需自管服务器、数据库、域名解析、Git 平台集成或自动发版。

**首发范围**　完成第 1～3 步即可独立上线。首次只准备一个应用版本和一张维护页。第 4 步的双版本切换在首次更新时使用，迁移另议。

**技术与依据**　Vue 3、Vite、Hash 路由、QuickJS Web Worker、WASM。沿用 [V1 制包和托管要求](../reviews/2026-12-30-v1-release.md)、[本地回归套件](../reviews/release-tests/README.md)及[真机操作清单](../reviews/2026-12-30-v1-local.md)。Cloudflare 负责分发文件，学习者粘贴的代码仍在浏览器内执行。

## 边界和取舍

- 暂停原接入计划 E～H。工作室的审批、账号、密钥、域名、服务器、共享存储及排期全部排除。等项目正式纳入后再单独评估迁移。
- 保留本仓现有 `dev`、受保护的 `main`、PR 独审和 `studio-verify`。该检查在个人仓执行，名称不影响部署独立性。合并、推送、文档更新和重跑都不会上传站点。首版不增加发布工作流。
- 优先使用个人免费方案。[静态文件请求的计费规则](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)与运行服务端代码不同。本方案不运行服务端业务逻辑。若需付费、变更其他项目设置或目标网络无法稳定访问，在上传应用前停下，另议仅限个人的托管选择。
- 采用已验证的 Node 26.15.1、pnpm 11.15.1 及冻结锁文件。Wrangler 单独安装在本项目隔离工具目录，实施时核定兼容稳定版并记录。无需升级前端依赖。正式发布、远端写入、浏览器测试按当次授权执行。不要把令牌、账号信息或私有回执放入公开仓。

## 重点复核

| 容易遗漏的情况 | 验收位置 |
|---|---|
| 个人账号选错、预览链接意外公开、国内常用网络打不开 | 2、3，先用无业务内容的样页验证 |
| 根目录旧 dist、RC2 或测试日志被误传 | 1、2，独立候选目录和文件清单 |
| 首页可用，实验因 Worker 策略或 WASM 类型失败 | 2、3，实跑命中 42 并检查停止后重跑 |
| 已打开的页面在切换或回退后才请求实验资源 | 4，验证两个方向的首次懒加载 |
| 预览后版本变化，或首发没有上一个健康版本 | 3、4，绑定版本 ID，预置独立撤下办法 |

## 1　仅在本地适配上传目录

**交付**　[本地准备脚本](../../scripts/prepare-static.mjs)和[独立测试](../../src/__tests__/static-deploy.test.ts)。无需云端账号，脚本不登录、不上传、不切换版本。

设置与制包时一致的 `VITE_SITE_ORIGIN`，执行 `pnpm release:prepare <候选目录> <新上传目录> [兼容资源来源目录]`。输入为含 `release.json` 和 `dist/` 的候选目录。目标的父目录需已存在，目标本身必须不存在且在两个候选目录以外。传入第三个参数时，只有同站点的已验指纹资源可以补入。任何一步失败都不应继续上传。

- [x] 在开发副本中用测试数据验证。读 [制包脚本](../../scripts/build-release.mjs)、[清单校验](../../scripts/check-release.mjs)、[预览服务](../../scripts/preview-release.mjs)和[地址校验](../../scripts/site.ts)。在 `src/__tests__/release.test.ts` 旁补独立的 `static-deploy.test.ts`，先证实本地包、错误地址、清单外文件、同名不同内容的资源被拒。再验正确样本和两版兼容清单。
- [x] 仅新增一个本地准备入口 `scripts/prepare-static.mjs <候选目录> <新上传目录> [兼容资源来源目录]`，在 `package.json` 中记为 `pnpm release:prepare`。复用 `verify`，确认正式源和干净提交。在新目录按清单复制当前站点，按需加入上一版已验指纹资源，并生成[托管规则文件 `_headers`](https://developers.cloudflare.com/workers/static-assets/headers/)。按版本预览域名匹配 `X-Robots-Tag: noindex`，测试正式域名不会命中这条规则。原始 dist 不变。上传目录不含 `release.json`、运维脚本、源码、测试结果或凭据。
- [x] 对首页、固定资源和带哈希资源分别配置响应头，避免同一字段匹配多条冲突规则。普通页面不允许动态求值，只有实验 Worker 允许 `wasm-unsafe-eval`。WASM 为 `application/wasm`。入口重验证，指纹资源长期缓存。Hash 路由无需 SPA 兜底，缺失文件须返回 404 和 `no-store`。检查两版叠加后的规则数量和单行长度不超过平台限制。先按本地样本检验生成的规则，平台行为在第 2 步实测。
- [x] 跑 `pnpm test --run --maxWorkers=2`、`pnpm typecheck`、`pnpm lint`、`git diff --check` 及现有两组 Python 检查。两组 Python 检查分别为 `python3 -B -m unittest discover -s .github/scripts` 和 `python3 -B -m unittest discover -s deploy/tests`。确认测试完整通过，核对应用源码与现有工作流没有改动，再做代码评审。

### 第 1 步本地验收记录

- 2026-12-31 在 macOS 上使用 Node 26.15.1、pnpm 11.15.1 和 Python 3.16.0a2 执行上方命令。原有 619 项单测通过。新增 23 项，合计 60 个文件、642 项全部通过。类型、Lint、差异检查通过。两组 Python 测试分别通过 13 和 22 项。未改动应用源码、依赖版本、锁文件及工作流。
- 从个人仓干净基线 `b6dd29b` 在本机隔离副本生成 Vite 样包。核对锁文件后复用已安装依赖，使用示例源 `https://proto-js.personal-sample.workers.dev`。运行 `release:build`、`release:check`、`release:prepare`，27 个站点文件与原始输出逐字节相符，摘要与清单一致，入口 SHA-256 前 12 位为 `d58ea4825427`。新目录仅多出 `_headers`，共 31 条规则，单行最长 249 字符。原 RC2 本地包被拒绝，ZIP 摘要未变。
- 用原包的本地预览处理函数核验 GET、HEAD、304 和缺失路径 404 共 88 项。针对样本域名与版本预览域名模拟规则匹配共 64 项。双版本样本验证入口、固定文件与两套指纹资源，100 条规则通过、101 条拒绝。另用临时副本构造 2000 与 2001 字符的头部行，前者通过，后者在写入前拒绝。隔离副本中逐项改变 22 处行为，测试均检出，恢复后复跑通过。
- 独立代码评审指出原包目录保护存在一项重要问题。macOS 大小写别名、软链接后接 `..` 均已在隔离副本复现误写。主包和兼容包各自只解析一次路径，保护检查和读取共用结果。修正后两类输入在写入前拒绝，正常输出逐字节相同。修订稿由实施者复验，未二次独审。
- 上述地址仅用于生成元数据。未访问示例地址。实际平台的响应头解析、404 状态、预览访问控制、可达性和三内核回归在后续授权阶段验证。`noindex` 只标记收录意图，不提供身份验证。

## 2　验证个人托管条件，生成正式包

**交付**　有效根地址、访问限制、首次撤下目标、只读候选包、最小上传目录及本地版本记录。仅在获准后创建个人站点和上传无业务内容的测试页。

- [ ] 先核对个人账户及独立子域。拟用 `https://proto-js.<个人子域>.workers.dev`，以实际可用地址为准。不要修改已有账户子域，若无法区分个人与共享账号就停下。
- [ ] 首次创建只放不包含应用的维护页，禁止收录，保留其版本 ID。对本项目单独配置 [Cloudflare Access](https://developers.cloudflare.com/workers/configuration/cloudflare-access/)，范围选单个 Worker 的预览版本（`preview_worker`），仅允许本人访问。用样页验证匿名访问取不到预览页面和资源，允许身份可打开，同一时间正式入口能匿名打开维护页。不要开启账号级策略。
- [ ] 用不含应用的样本验证常用宽带和手机网络可以打开 HTTPS 页面、加载哈希资源。验证分路径响应头、错误响应、版本上传、按 ID 切换和恢复维护页。若不满足要求，先报告差异并停在样本阶段，不公开应用。
- [ ] 取得提交、合入及推送授权后，从 dev 走受保护 PR，正式包只取已通过检查的干净 main。

在本机另设 `SITE_ORIGIN` 为实测正式源，`CANDIDATE` 和 `UPLOAD` 为仓外两个不存在的新目录。最后一项仅准备文件。

```sh
set -eu
export VITE_SITE_ORIGIN="${SITE_ORIGIN:?}"
pnpm release:build "${CANDIDATE:?}"
pnpm release:check "$CANDIDATE"
pnpm release:prepare "$CANDIDATE" "${UPLOAD:?}"
```

- [ ] 核对 `release.json` 的 origin、dirty 为 false、文件摘要及完整提交，另比对 `git rev-parse HEAD` 和已检查的远端 main。检查 canonical、分享图与收录状态。RC2 只作本地对照。首发用正式包副本跑现有三内核全量回归，保持正式源，跳过复跑说明中的本地重建步骤。按当前套件每内核 700 项、长测至少 30 分钟，失败和缺项均为零。回环故障脚本不得指向线上。复核原包摘要不变。

## 3　先预览，再按已验版本公开

**交付**　受控预览地址、版本 ID、真机回执和首发结果。上传和公开是两个动作。每次操作前核对个人账户及项目名。

- [ ] 在本机记录已确认的个人项目名 `WORKER_NAME`。默认[版本地址](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/)可能公开，先确认访问限制继续生效。获准后从隔离目录使用 [Wrangler 的版本命令](https://developers.cloudflare.com/workers/wrangler/commands/workers/) `wrangler versions upload "${UPLOAD:?}" --name "${WORKER_NAME:?}"`，记录返回的版本 ID 和预览地址。不要用直接发布命令跳过预览。
- [ ] 在受控地址核对实际文件摘要、页面和 Worker 响应策略、WASM 类型、ETag 与 304、缺资源处理和禁止收录。匿名访问不能读取预览内容。按用户路径验证首页、13 课、8 案例、自由实验、主题、分享和 PNG 导出。重点检查 `#/s/d2?step=3&theme=neon`、`#/examples/04`、`#/lab` 和实验 `const base = { x: 42 }; const obj = Object.create(base); const v = obj.x`。核对命中 42、停止、恢复和离页清理。用户完成 iOS Safari 和 Android 真机确认。
- [ ] 首发前交给用户核对正式地址、提交、版本 ID、撤下目标和允许的故障处置。明确批准后将已验 ID 记为 `VERSION_ID`，再次比对账户、站点和现役版本，再用 `wrangler versions deploy "${VERSION_ID:?}@100%" --name "${WORKER_NAME:?}"` 切换。正式地址允许公开，预览继续受限。禁止临时重建或用最新版本代替指定 ID。
- [ ] 切换后立即复验正式源、分享元数据、深链、实验和导出，5 分钟及 15 分钟复查。正式页面无预览限制。出现白屏、Worker 不可用、资源缺失等问题，按获批范围撤下或恢复，再用原失败操作复测。目标为发现故障后 5 分钟内恢复可用或撤下。记录结果和未验项，不以首页 HTTP 200 代替功能验收。

## 4　日常更新、回退与以后迁移

**日常操作**　选择已验证的 main 提交 → 本地制包并上传预览 → 确认版本 ID 后发布。无站点或托管规则变化就不发版。保留当前版和上一份健康版的完整包、摘要及版本 ID。每次上线前查回退目标仍可用。

- [ ] **普通更新。** 按[平台跨版本资源行为](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/)验证。若 A、B 的指纹资源集合有变化，先准备保留 A 入口并包含 A、B 两套哈希资源的过渡版本，再准备 B 入口与同一资源集合。两份均在预览验证。先切过渡版并核验，再切 B。脚本复用上面的准备入口，交换主、次目录生成过渡版。兼容资源仅来自各自原始清单中的 `assets/`，固定文件始终只取主版本。建议首版兼容窗口 24 小时，期间暂缓引入第三套资源。
- [ ] **普通回退。** 优先按 ID [回滚](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)到已验过渡版本，让已打开的 B 页面仍能请求原 Worker。首发无健康旧版时回到维护页。若资源本身存在风险，撤下受影响版本并提示重新打开，不为兼容保留问题资源。用[双向切换测试](../reviews/release-tests/switch.mjs)在本机验证 A → B → A，实站只做正常路径复查。记录两方向的草稿、实验和懒加载结果。
- [ ] **迁移时再做。** 保持站点入口和资源使用根路径，正式地址只由 `VITE_SITE_ORIGIN` 输入。项目正式纳入工作室后，另行讨论仓库归属、域名及发布权限。若换域名，按新正式源重新构建、验收分享图与深链，再决定旧址跳转和退役。本轮不预建任何迁移通道。

## 授权边界

已确认个人 Cloudflare 账户和默认 `workers.dev` 地址的方案方向。本次仅授权第 1 步。创建或使用个人云资源、上传、浏览器验收、提交推送、公开与故障处置仍按各自授权推进。若首选平台条件不满足，先保留本地成果，再确认个人托管替代方案。
