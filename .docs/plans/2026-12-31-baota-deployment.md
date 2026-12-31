# Proto 个人服务器部署计划

> 2026-12-31 · A～C 已完成，D 已公开首发，真机改为上线后由用户验收。各阶段按 `superpowers:executing-plans` 推进，勾选表示对应项目已实测通过。

**目标**　个人仓 GitHub Actions 完成构建和发布，个人服务器的宝塔 Nginx 托管纯静态站点。日常发布只切换文件版本，宝塔可独立管理网站、域名、访问配置及日志。

**依据**　沿用[本地制包验收](2026-12-31-independent-deployment.md#第-1-步本地验收记录)和[V1 上线条件](../reviews/2026-12-30-v1-release.md#域名和托管确定后)。本次改用自有服务器，停止原 Cloudflare 后续步骤。沿用个人项目的 Actions 构建、限定 SSH 身份、版本目录和失败回退。线上无需运行 Node、PM2、数据库或容器。

## 方案与边界

- 仅使用个人仓、独立站点、专用部署身份和专用目录。不联系或使用工作室资源。若个人与共享资源无法隔离，停止对应线上操作。保留现有受保护的 `dev → PR → main` 和仓内 `studio-verify` 检查，检查名称不代表外部调用。
- 域名通过 `PROTO_SITE_ORIGIN` 提供，只接受已核验的独立 HTTPS 根地址。本站地址为 `https://proto-js.huberyyang.site`，开发仍用示例源。沿用现有证书续签方式。
- 首发采用 `main` 手动准备 → 受控验收 → 指定同一版本公开。稳定后可单独启用 `PROTO_AUTO_DEPLOY=true`，仅普通应用变更随受保护的 `main` 合入自动更新。缺省关闭。纯文档、PR、开发分支、标签、强推、重跑、检查失败和混合或发布规则改动均不能自动发版。混合改动经复核后走手动发布。
- 工作目录为 `/www/wwwroot/todo-prototype`。宝塔网站根指向 `current`，只允许指向 `maintenance` 或某版的 `public/`。每版清单和接收目录在 Web 根之外。哈希文件由本站 `shared/assets/` 提供，固定文件仅取当前版本。面板不保管 GitHub 令牌，Actions 不登录宝塔、不写 Nginx 配置。

## 重点复核

| 情况 | 预期 | 批次 |
|---|---|---|
| 合并了文档、重跑旧任务或构建时 main 前进 | 不会自动更新或覆盖新版本 | B |
| 旧页面切换后首次打开自由实验 | 发布和回退后都能取到匹配的脚本、Worker 和 WASM | A、D |
| 首页正常但 Worker 被策略拦截，或缺失文件被改写为 HTML | 检查响应头与实际执行，缺失返回 404 且禁止缓存 | A、D |
| 面板显示网站但实际流量由主配置中的另一个站点处理 | 核对生效配置、目录、日志及站点级修改的实际效果 | C |
| 上传中断、磁盘不足或切换后探测失败 | 旧站可用，仅撤下本次版本，不影响并行版本和其他站点 | B、D |

### Task 1 · A　本地静态包与 Nginx 规则

**文件**　调整 [prepare-static.mjs](../../scripts/prepare-static.mjs) 和 [static-deploy.test.ts](../../src/__tests__/static-deploy.test.ts)，新增 `deploy/nginx-proto.conf.example` 和 `deploy/tests/test_proto_nginx.py`。沿用 [check-release.mjs](../../scripts/check-release.mjs) 和 [preview-release.mjs](../../scripts/preview-release.mjs)。

- [x] 先用测试证明当前输出还包含 Cloudflare 专用规则。保留 `pnpm release:prepare <候选目录> <新目录>` 的清单校验、原包保护和冲突检测，改为仅生成静态文件。删除专用 `_headers` 生成和平台限额测试，将缓存、访问策略断言转到真实 Nginx。兼容资源在服务器按原始清单合并，避免双重保留。
- [x] 模板只包含本站可放入宝塔站点配置的规则。首页和固定资源重验证，哈希资源长缓存。区分普通页面与实验 Worker 的 CSP，仅后者允许 WASM 编译。正确发送 `application/wasm`，保留防嗅探和来源策略。Hash 路由不做通配首页回退。不存在的资源返回 404 和 `no-store`，清单、配置、日志和私有文件不可访问。
- [x] 用临时目录和回环端口启动隔离 Nginx，验证 `nginx -t`、GET、HEAD、304、缺失请求以及实际 Vite 包。专门检查 [Nginx 响应头继承](https://nginx.org/en/docs/http/ngx_http_headers_module.html#add_header)与错误页。测试前后清点进程与目录，不操作运行中的服务。

### Task 2 · B　个人仓 Actions 与本地发布演练

**文件**　扩展现有 [deploy.yml](../../.github/workflows/deploy.yml) 与 [工作流测试](../../.github/scripts/test_workflow.py)，新增 `scripts/publish.sh`、`deploy/proto_release.py` 和 `deploy/tests/test_personal_release.py`。仅使用系统工具和标准库。

- [x] 先测试分支、事件、人工操作和自动开关组合。保留默认手动只检查，显式区分准备、发布、回退。新作业必须等待原检查成功；调整现有测试只提取对应作业，不依赖它位于文件末尾。另用 actionlint 校验工作流。
- [x] 只在无部署密钥的构建作业内用 Node 26.15.1、pnpm 11.15.1、冻结锁文件，针对当前提交运行 `release:build`、`release:check`、`release:prepare`。静态包随附清单作内部核验，清单不进站点根。以完整提交号、运行编号与摘要绑定版本；发布和回退不重新构建。
- [x] 上传作业使用[限定 main 的 GitHub Environment](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)、只读仓库权限和[串行发布](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)。密钥仅给传输步骤。校验 SSH 主机指纹，禁止使用 root、面板口令及其他站点密钥。使用受限发布入口，切换前复核远端 main、目标提交与当前站点版本。
- [x] 接收端只处理限定站点和参数。临时接收后核对文件、路径及摘要，拒绝软链接、越界、同名异内容资源及空间不足。加站点锁，先准备哈希资源再原子替换 `current`。保留当前和上一个健康版本，旧页资源至少保留 24 小时。清理只触及本工具有清单且无引用的过期产物。
- [x] 只在临时目录模拟首次上线、A → B → A、重复触发、并发、断传、过期提交与故障回退。故障时核对在役版本仍为本次发布才可撤回。全程使用本地替身，不触发 GitHub，不连接服务器。

**A、B 每批验收**　运行 `pnpm test --run --maxWorkers=2`、`pnpm typecheck`、`pnpm lint`、`python3 -B -m unittest discover -s .github/scripts`、`python3 -B -m unittest discover -s deploy/tests`、`git diff --check` 及该批专项检查。B 另跑 `bash -n scripts/publish.sh` 和 ShellCheck。复核实际差异、性能和测试覆盖，记录通过及未验边界。缺少工具时仅在隔离目录准备，禁止静默跳过。

### Task 3 · C　宝塔与仓库接入

- [x] 按个人服务器项目约定，先只读核实目标域名、目录、容量、Nginx 虚拟主机加载方式、证书续签与部署身份条件。只查本站必要信息。历史记录存在手写主配置的站点，不能推断面板配置一定生效。
- [x] 单独确认生产变更范围后，通过[宝塔纯静态建站](https://docs.bt.cn/user-guide/site/php/create-web/)登记独立网站，先放无应用内容的维护页。确认网站列表、域名、根目录、日志和实际响应一致，保留面板配置标记。不得覆盖全局配置、修改现有站点或改动共用证书。若必须调整共享配置，先停止并说明影响。
- [x] 安装本站专用受限发布入口，配置 GitHub 环境与专用 SSH 身份及已核指纹。保持自动开关关闭，用无业务样页核验访问范围、传输与回退。任何密钥值不进仓库或日志。

**C4 合入验收**　已授权本批提交、推送、受保护 PR 和分支同步。对照[个人仓 PR](https://github.com/Hub-yang/todo-prototype/pulls?q=is%3Apr+head%3Adev+base%3Amain)与[检查记录](https://github.com/Hub-yang/todo-prototype/actions/workflows/deploy.yml)，核对独立评审的基线、合并测试提交和实际合并树。通过后生成合并提交，确认没有并行提交再快进 `dev`。本批合入只检查，`package` 与 `deploy` 都应跳过。

### Task 4 · D　验收与首发

- [x] 用绿灯 main 生成唯一候选。按[原回归套件](../reviews/release-tests/README.md)对同一包执行本地三内核回归，每内核 700 项、长测至少 30 分钟，失败、缺项和意外控制台记录均为零。浏览器验证另获当次同意，线上不跑故障或压力用例。
- [x] 通过受限入口验收同一候选，未授权访问取不到预览资源。检查 HTTPS、分享图、深链、13 课、8 案例、自由实验命中 42、停止与恢复和 PNG 导出。另在本机验证新旧页面切换。[自动化验收](#d-真机前验收)已完成。
- [ ] 按用户决定由本人在[正式站](#d-公开首发)完成真机验收，重点核对触控、输入法、系统剪贴板和图片保存。
- [x] 明确首发授权及故障处置后切换已验版本，立即及 5、15 分钟复查。首发失败恢复维护页，更新失败回到上一健康版，目标 5 分钟内处理。验证回退后再决定是否启用日常自动发布，常规发版无需重载 Nginx。

## 个人站点操作约定

以下为 C 阶段已配置的接入项。地址不写死在程序中。

| 位置 | 当前约定 |
|---|---|
| 个人仓变量 | `PROTO_SITE_ORIGIN` 为已核验的 HTTPS 根地址。`PROTO_PACK_CERT` 为本站传输专用的 PEM 公钥证书。`PROTO_AUTO_DEPLOY` 留空，后续获准才设为小写 `true`。 |
| GitHub Environment | `proto-production` 只允许受保护的 `main`，首发按人工审批配置。环境 Secrets 为 `PROTO_SSH_HOST`、`PROTO_SSH_PORT`（默认 22）、`PROTO_SSH_USER`、`PROTO_SSH_KEY`、`PROTO_KNOWN_HOSTS` 和 `PROTO_PACK_KEY`。主机公钥需独立核验，非默认端口使用 `[主机]:端口` 格式。 |
| 服务器 | 站点专用普通用户，仅能写独立目录。由管理员将[接收脚本](../../deploy/proto_release.py)放在该用户不可写的目录，使用 Python 3.9 以上及系统 CA。对专用 SSH 公钥使用 [restrict 与强制命令](https://man.openbsd.org/sshd.8#AUTHORIZED_KEYS_FILE_FORMAT)，固定调用 `/usr/bin/python3 -I <脚本绝对路径> <核准源地址>`，禁用任意命令、转发和交互式终端。 |
| 宝塔站点 | 在同一文件系统准备独立的 `releases/`、`shared/assets/`、`maintenance/index.html`，初始相对链接为 `current → maintenance`。面板根目录只指向 `current`。按[站点模板](../../deploy/nginx-proto.conf.example)核对生效规则、HTTPS 及证书验证路径。面板生成的私有文件与配置放在版本目录之外。 |

[公开仓库的工作流产物可由有读取权限的用户下载](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)。因此只上传加密文件，保留一天。传输证书和对应私钥另行生成，不复用 SSH 或网站 TLS 密钥。构建作业只取公钥证书，传输作业解密后先比对包摘要。接收端再核对清单、提交号、站点源和每个文件。版本号格式为 `完整提交号-运行编号-清单SHA256`。

| Actions 操作 | 版本号与结果 |
|---|---|
| `check` | 默认只检查。无需配服务器。 |
| `prepare` | 留空版本号。生成一个候选并记下日志中的版本号。公开入口不变，候选预览须另走 C、D 的受控入口。 |
| `publish` | 填已经验收的版本号。检查当前 main、候选及准备时的在役版，原子切换后在服务器检查全部文件。 |
| `rollback` | 填要撤下的在役版本号。只能回到其记录的上一健康版，首次可恢复维护页。发布、回退都不重新制正式包。 |

自动模式还要从在役提交重新核对完整差异。维护页、基线缺失、混合改动和部署规则变化均需人工复核。传输中断后先核对 `current` 与健康标记，不盲目重跑。候选一经尝试发布不可复用。下一次准备时才会回收满 24 小时的无引用版本，保留在役和前一版本。单包上限 16 MiB、256 个站点文件，接收前检查可用空间。硬链接、面板真实根路径、服务器到本站的 HTTPS 连通性均需在 C 实测。

## A 本机验收

- 在临时干净副本用 `b6dd29b` 和未联网的示例源运行 `pnpm release:build`，再用当前脚本执行 `pnpm release:check`、`pnpm release:prepare`。27 个站点文件逐字节一致，入口摘要前缀 `77a78ebc83ec`。原 RC2 压缩包校验通过，尝试将本地验收包当正式包会被拒绝。该样本不用于首发。
- 旧版先检出 2 项失败，移除平台输出后制包 19 项通过。Nginx 1.31.11 独立前缀与回环端口，启用和不启用面板 404 页分别验证 `nginx -t`、GET、HEAD、304、404、405、切换和回退。空配置先检出差异，首版又检出缺失 Worker 会被长缓存。拆分 Worker 匹配并复测，10 项通过，测试进程已退出。
- 按本页每批命令执行，Vitest 638 项、Python 13 + 32 项、类型、Lint 和差异检查通过。原平台的 4 项模拟测试已由真实服务验证取代。宝塔实际配置与浏览器执行待 C、D。

## B 本机验收

- 本机运行 `pnpm test --run --maxWorkers=2`、`pnpm typecheck`、`pnpm lint`、`python3 -B -m unittest discover -s .github/scripts` 和 `python3 -B -m unittest discover -s deploy/tests`。Vitest 638 项通过。Python 3.9.6 与 3.16.0a2 均通过 16 + 54 项。部署测试需 Node 26.15.1、OpenSSL 和 PATH 中的 Nginx。设置 `PROTO_TEST_PUBLIC` 为已校验的站点文件目录可一并逐文件核对。类型、Lint、`git diff --check`、`bash -n scripts/publish.sh`、ShellCheck 0.12.0 及 actionlint 1.7.12 通过。
- 临时使用 `@actions/expressions` 0.3.62 评估两个作业在 2,688 组上下文中的条件，结果符合预期。17 组工作流、14 组 Nginx 配置负对照全部检出，包括 404、405 防嗅探与来源策略。作业条件组合验证未常驻 CI。独立执行汇总脚本、加密与解密、SSH 替身和接收脚本。覆盖手动与自动、失败、重跑、远端提交变化、目标过期、断传、锁冲突及容量不足。切换后空间不足时也可用预先创建的链接恢复。
- 回环 TLS 使用 Nginx 1.31.11、OpenSSL 4.1.1 和测试进程专用证书。真实 Vite 样本走封包、加密、模拟传输、验包和站点切换，27 个文件摘要匹配，20 个指纹文件。用同一提交的不同运行号完成维护页 → A → B → A。再持续移走两版共用的 WASM。探测失败后由接收端回切 A，补建经过核验的共享链接并重新探测，27 个文件全部匹配，最后主动退回维护页。不同内容版本的旧页兼容与同秒等长首页切换另用合成样本验证。修复了等长更新错误返回 304、异常链接和误删风险。
- 本轮没有访问候选域名、连接个人服务器、写 GitHub 或进行浏览器验收。托管运行器、真实 SSH 身份、宝塔配置、可信 HTTPS、受限预览和真机均待 C、D。没有构建可直接首发的正式候选。

### 独立评审与复验

- 只读复核当前 dev 相对 `b6dd29b` 的工作区差异，包含新文件。评审发现两项重要问题。首次演练由故障注入器复原 WASM，只能证明入口回切。取消这一步后原实现出现 `missing after rollback`，修复后按旧清单恢复缺失链接并复验 HTTPS。遇到未知同名内容则保留现场，明确报告回退后检查失败。
- 健康探测原来只查 CSP 片段。遗漏页面脚本权限、遗漏 Worker 连接权限、策略重复、允许不安全求值及首页错误长缓存五例均先复现再修复。现在对照单一完整页面与 Worker 策略、MIME、缓存、ETag、防嗅探和来源策略。响应头规则变更需同步[本地预览](../../scripts/preview-release.mjs)、[站点模板](../../deploy/nginx-proto.conf.example)与[接收端](../../deploy/proto_release.py)，由实际 HTTP 响应验证。
- 另复现过期目录损坏导致后续发布持续失败。现在跳过并报告失效清单，保留不明内容。在役版本与待发布包的核验条件不变。上述修复均由实施者用失败用例及全量回归复验。

## C 个人站点验收

- **站点与证书**　两台权威 DNS 与服务器解析均指向个人主机，未新增 DNS 记录。沿用通配证书与原续签流程。宝塔站点模型和持久化记录均仅匹配本域名一次，主目录为 `current`，使用纯静态配置和独立日志。通过宝塔原生站点、域名模型登记，未执行会检查防火墙及递归调整权限的建站向导。面板管理界面未做浏览器验证。
- **Nginx**　用 `nginx -t` 验语法，过滤 `nginx -T` 比对加载文件、元数据与告警。新增本站配置后平滑重载，等旧进程退出再核对。宝塔随后为本站自动加入本机访问统计，单独核实仅写本地日志套接字。原有 18 份配置清单及元数据一致，主进程未变，零告警。未编辑共享配置、证书或其他站点，未对其他站点发请求。
- **访问与隔离**　服务器回环、服务器按域名访问和外网直连核对了可信 HTTPS 及维护页摘要。外网按已核实地址直连，保留域名和证书校验。HTTP 跳转保留查询参数，首页 GET、HEAD 返回 200，条件请求 304，缺失资源和清单 404 且禁止缓存。本站访问日志增加，错误日志为空。维护页禁止索引，不加载应用。
- **受限发布**　部署身份已锁密码且无附加组，脚本和授权文件由管理员控制。核对主机公钥、部署目录权限、强制命令和拒绝非约定指令。个人仓环境只接受 `main` 分支，需仓库本人审批，管理员不可跳过。已回读六项环境密钥名称、公开传输证书和站点来源。传输证书有效至 2028-12-30 UTC，届时成对轮换，独立于网站 TLS 证书。自动发布变量未设置。
- **演练与回退**　用独立密钥对九份无业务样本做 CMS 加解密，实测受限 SSH 的 `status`、`prepare`、`publish`、`rollback`。准备阶段的资源不公开。首次外部校验因本地临时脚本的 zsh 比较语法中断，核实在役版本后精确回退。修正后以新运行号完整复验。两次切换均通过服务器逐文件 HTTPS 探测。外部复核维护页字节、ETag 变化与恢复、WASM 类型、Worker 策略及回退后共享资源可用。两版仅为维护样本，按 24 小时保留规则由后续准备清理。公开入口已回到 `maintenance`。
- **验证边界**　复跑 A、B 验收命令，638 项前端测试、16 项工作流和 59 项部署测试通过，类型、Lint、脚本语法、ShellCheck、actionlint 和原 RC2 压缩包校验通过。真实样包由本机经受限 SSH 发送。GitHub 托管运行器读取生产凭据及传输正式候选、受限预览、浏览器、真机和首次公开留给 D。

### C4 同版复核

[PR #2](https://github.com/Hub-yang/todo-prototype/pull/2) 首次运行时，分类、构建和测试通过，同版复核尚未登记，合并检查按预期拒绝。旧测试合并提交未放行。独立评审提出以下两项风险，均在临时站点复现。

- 旧用例在两版已共用 WASM 后才模拟链接丢失。改为切换前先丢失链接，再让新版校验失败，原来清理失败版会带走在役文件。现在优先使用在役清单核实的文件补链，切换和恢复复用同一处理逻辑。也覆盖切换前中断及未登记的同名文件。
- 曾退役超过 24 小时的上一版，在尝试回退时可能短暂对外可见。探测失败后原先仍按旧时间清理，影响新打开的页面。现在从本次撤回重新计时。时间更新失败也会先执行恢复探测。

运行 `python3 -B -m unittest deploy.tests.test_personal_release.Site`，22 项通过。五条新用例先验证失败再修复，使用 12 组 `PYTHONHASHSEED` 复验均通过。Python 3.9 与 3.16 两套本机环境均通过 16 + 59 项，线上未执行故障注入。接收脚本由管理员独立安装，合入后须核对服务器脚本与合并树的 SHA-256 一致。

## D 真机前验收

本节记录首次公开前的候选与受限预览，实际首发见[公开首发](#d-公开首发)。

- **唯一候选**　[个人仓检查](https://github.com/Hub-yang/todo-prototype/actions/runs/52885646349)通过，打包和传输按预期跳过。[手动准备](https://github.com/Hub-yang/todo-prototype/actions/runs/52886457296)的五个作业通过，仅审批本次 `prepare`。候选号见下方。核对 `main`、`dev`、接收端脚本及原包清单。从已准备目录只读取回同一份候选，27 份文件、站点来源、`dirty=false` 和摘要匹配，入口 `40fb6729d5a0`。
- **本机复验**　运行上方 A、B 的单测、类型、Lint、工作流和部署测试命令，638 + 16 + 59 项通过。历史记录基准 6 组通过。设置正式 `VITE_SITE_ORIGIN`，对原包执行 `pnpm release:check`、`scripts/preview-release.mjs` 及[回归套件](../reviews/release-tests/README.md)内 `headers.mjs`、`brand.mjs`、`run.sh`、`https.mjs`、`switch.mjs`。Chrome 159、Firefox 162、WebKit 27.2 各 700 项通过，另有品牌检查各 5 项。每内核长测至少 30 分钟、504 次操作，失败、缺项和意外控制台记录均为 0。三内核在本机用 `22ecb73` 和本次候选演练 A → B → A → B，旧页、草稿、实验模块和 Worker 可继续使用。两版 WASM 摘要一致。
- **受限入口**　仅新增本人授权的独立临时配置并平滑重载。主进程和原有 18 份配置基线不变。预览使用专用登录、禁止收录并禁止缓存。27 份文件匿名访问均为 401，授权后逐个核对 SHA-256、MIME、页面与 Worker 的 CSP。未开放的清单和缺失的 JS、Worker、WASM、CSS 均为 404 且禁止缓存。正式入口仍指向维护页，除首页外的 26 份候选文件在正式站均为 404。
- **正常操作**　受限 HTTPS 下逐内核验证初访、复访、分享图、旧课深链、13 课 64 个状态、8 案例 10 个分支及 37 个查找选项。实验从 `obj` 到 `base` 命中 42，确认点击停止、Worker 退出、旧图禁止导出和再次运行。两种配色的 PNG 均下载并解码。移动视口、系统返回和隔离剪贴板通过自动化检查。真实触控、输入法、系统剪贴板和保存由用户持机确认。
- **验收校准**　首轮品牌探针未传正式来源，改正环境后用原包从头复测。Firefox 的短样本在第二次点击前已结束，改用有界样本并记录两次点击的即时按钮状态。WebKit 的来源匹配问题用本机虚构账号复现，改用仅连预览域名的隔离会话，保留真实 TLS 校验。独立复核后补齐响应头、缺失路径和版本切换证据。未改应用和部署逻辑，未放宽预览鉴权。

```text
340748007be38156f871f4da515134c4642da29d-52886457296-b60565f75d1dfce9ff8b318e88a2a926e0f37a5ed64783ad3fd01ad0620cf95a
```

## D 公开首发

2026-12-31，用户确认先公开、再自行真机测试，并单独授权本人身份审批[本次发布](https://github.com/Hub-yang/todo-prototype/actions/runs/52891642294)。个人仓在受保护的 `main` 上执行一次 `publish`，跳过 `package`，直接启用上方已验候选。服务器在北京时间 11:16:17 写入健康标记，原维护页保留为首发回退目标。未重载 Nginx，未启用自动发布。

- **公开入口**　[正式站](https://proto-js.huberyyang.site/)无需登录，页面中的规范地址和分享地址均为正式域名。[分享图](https://proto-js.huberyyang.site/og-proto.png)尺寸 1200 × 630，页面与响应头均未禁止收录。未向搜索引擎或第三方分享服务提交地址。
- **三次复查**　北京时间 11:16:27、11:21:33 和 11:31:38 通过公网 HTTPS 取回正式站文件，三轮均有 27/27 份文件的 SHA-256 与验收版一致。MIME、CSP 和缓存策略符合预期。首页、分享图、Worker 与 WASM 的 ETag 条件请求均返回 304，未开放的清单和缺失的 JS、Worker、WASM、CSS 均返回 404 且禁止缓存。另用维护页的修改时间发起条件请求，HTTP/2 返回新版首页 200。
- **服务器核对**　三轮只读核对在役链接和健康标记，均指向同一版本。20 个共享资源硬链接、维护页回退文件和 Nginx 进程保持不变，本站错误日志为空。
- **交接**　用户使用正式链接真机体验，结果待反馈。受限预览及其凭据仍独立保留，撤除时需要另行确认临时配置清理与必要的平滑重载。生产环境未主动演练回退。
