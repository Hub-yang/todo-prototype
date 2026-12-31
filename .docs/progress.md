# 进度与待办

2026-12-31 [正式站](https://proto-js.huberyyang.site/)已上线。[个人仓 publish](https://github.com/Hub-yang/todo-prototype/actions/runs/52891642294)启用已验候选 `3407480`，未重新打包。上线即刻及第 5、15 分钟复查均通过，27 份文件摘要与验收版一致。见[首发核对记录](plans/2026-12-31-baota-deployment.md#d-公开首发)。自动发布关闭。

2026-12-31 [D 真机前验收](plans/2026-12-31-baota-deployment.md#d-真机前验收)通过。[个人仓 prepare](https://github.com/Hub-yang/todo-prototype/actions/runs/52886457296)仅准备了 `3407480` 的一个候选。三内核各 700 项、30 分钟长测及本机新旧页面切换通过。受限 HTTPS 上已核对 27 份文件的鉴权和摘要，13 课、8 案例、自由实验停止与恢复、PNG 导出均通过。当时正式站保持维护页。

2026-12-31 [个人服务器接入](plans/2026-12-31-baota-deployment.md#c-个人站点验收)已核对宝塔配置、可信 HTTPS、专用部署权限和个人仓环境。`https://proto-js.huberyyang.site` 当时仅显示维护页。已用无业务样包完成受限传输、切换和回退，自动发布关闭。[同版复核](plans/2026-12-31-baota-deployment.md#c4-同版复核)补齐共享文件恢复和短暂退役的清理保护，638 项前端、75 项 Python 测试通过。受保护合入结果按[个人仓 PR](https://github.com/Hub-yang/todo-prototype/pulls?q=is%3Apr+head%3Adev+base%3Amain)与下方分支检查核对。该阶段未发布应用。

2026-12-31 [本地制包](plans/2026-12-31-baota-deployment.md#a-本机验收)与[隔离发布演练](plans/2026-12-31-baota-deployment.md#b-本机验收)通过。已修复[独立评审](plans/2026-12-31-baota-deployment.md#独立评审与复验)发现的共享资源恢复、策略校验及过期版本处理问题。638 项前端、70 项 Python 测试通过，已暂停 Cloudflare 路线。

2026-12-31 [前期独立制包](plans/2026-12-31-independent-deployment.md)已完成。第 1 步本地验收通过，新增 `pnpm release:prepare`，已用示例地址演练本地制包、文件筛选、响应头生成和两版资源合并。目录别名问题已修正，642 项单测、35 项 Python 测试、类型和 Lint 通过。个人仓保留受保护 PR 与检查。未创建托管项目、上传或公开站点。原接入计划 E～H 暂停，正式纳入工作室后再讨论接入与迁移。

2026-12-30 [首批接入记录](reviews/2026-12-30-studio-ad.md)对应[部署设计](specs/2026-12-30-studio-deployment.md)及[实施计划](plans/2026-12-30-studio-deployment.md)。已完成本地基线、统一检查适配和隔离演练。分支保护与首次合入以[实际 PR](https://github.com/Hub-yang/todo-prototype/pulls?q=is%3Apr+head%3Adev+base%3Amain)及其同版检查为准。当时的工作流只检查。首发、托管、迁仓、真机和生产审批仍需另行落实。

2026-12-30 [V1.0 发布准备](plans/2026-12-30-v1-release.md)已完成本地部分。以 `6f04635` 和本轮工作区生成 `proto-v1.0-rc.2-local`，入口 `017e90631a76`，实际文件放在忽略目录 `releases/`，根目录旧 dist 未使用。修复全景重排和导出缺节点、同页深链返回错位、旧版 Node 可能跳过校验的问题。619 项单测、6 组基准和本地两版切换与回退通过。三轮验收后，末轮 Chrome、Firefox、WebKit 各 700 项通过，各长测 30 分钟、504 次操作，零缺项、零意外控制台记录。见[验收报告](reviews/2026-12-30-v1-release.md)、[真机清单](reviews/2026-12-30-v1-local.md)和[复跑方法](reviews/release-tests/README.md)。此包禁止收录，不直接公开。

2026-12-29 [发布前专项验收](reviews/2026-12-29-release-acceptance.md)完成四轮本机验证。基线 `22ecb73`，已修复自由实验、历史导航、焦点、导出和画布首帧共 11 类问题。末轮 Chrome、Firefox、WebKit 各 683 项通过，各长测 30 分钟。577 项单测、6 组基准、类型、Lint 和生产构建通过。见[实施计划](plans/2026-12-29-release-acceptance.md)和[复验脚本](reviews/release-tests/README.md)。实际发布仍需下方待验条件。

## 此前批次

2026-12-16 [教学正确性五批计划](plans/2026-12-16-teaching-correctness.md)已完成本机验收，用户确认收尾。实施基线为 `ddb8a97`。8 例 10 版本共 45 个教学关键帧，生产包核对 180 组查询、36 跳、39 个旧步骤链接及自由实验。56 文件 566 项测试、6 组基准、类型、Lint、构建通过。见[验收记录和复看入口](reviews/2026-12-16-teaching-correctness.md)。

2026-12-16 [全站 UI 走查](reviews/2026-12-16-ui-audit.md)的 20 项已按[五批计划](plans/2026-12-16-ui-audit-fixes.md)完成本地修复。双 worker 全量 543 项、6 组性能基准、类型、Lint、构建和 Chrome 生产包 398 组状态采样通过。见[逐项复验、截图及真机待验范围](reviews/2026-12-16-ui-audit-fixes.md)。用户已确认本轮收尾。已包含在 `ddb8a97`。

2026-12-16 [八个案例与自由实验](specs/2026-12-16-prototype-workbench.md)已按[七批计划](plans/2026-12-16-prototype-workbench.md)完成本地实施，待用户本机确认。入口为 `#/examples/04` 和 `#/lab`。56 个测试文件 531 项、6 组性能基准、类型、Lint 和构建通过。独立评审的五项问题已修复。见[逐批验收和发布前待验](reviews/2026-12-16-prototype-workbench.md)。已包含在 `ddb8a97`。

2026-12-16 已完成[自由实验与八例独立技术预研](reviews/2026-12-16-prototype-lab.md)。已选 QuickJS Worker、Babel Parser，复用 H 画布与播放器。预研阶段未修改正式代码和依赖。后续需补验 Safari、部署限制与小屏阅读体验。

2026-12-16 更新。[H 版定稿](specs/2026-12-16-h.md)已按[五批计划](plans/2026-12-16-h.md)在 dev 工作区实现，待用户本地确认。首页直接演示基础查找、多实例继承和内置全景，左上 Proto 打开课程目录。原有链接和教学步骤保留。

[走查优化三阶段](plans/2026-12-16-h-polish.md)已完成。修复课程连线、短屏裁切及聚焦视口丢失，补齐键盘引用和带步骤结论的导出。40 个文件、422 项测试通过。生产构建在 320×568 和 1008×706 下共核验 128 个课程状态，详见[本轮验收及待验项](reviews/2026-12-16-h-polish.md)。

初版 H 共 39 个文件、403 项测试通过，类型检查、Lint、构建通过。浏览器回归 128 个课程状态，生产包另测 41 组。详见[验收与评审记录](reviews/2026-12-16-h.md)。

## 一期：已完成

[场景注册表](../src/scenes/index.ts)包含四组、13 个场景、51 个教学步骤。原始计划见[归档](archive/)，双主题视觉结论来自[九月走查](reviews/2026-09-11-一期走查.md)。

| 组 | 场景 |
|---|---|
| A 基石 | a1 对象字面量的隐式原型 · a2 `new` 到底做了什么 · a3 `prototype` 与 `__proto__` 正面对决 |
| B 查找与继承 | b1 属性查找逐跳 · b2 链的终点 null · b3 屏蔽（写操作不上溯）· b4 `Object.create` 与无原型对象 |
| C 语法糖 | c1 class 展开成 ES5 · c2 `extends` 的双链 · c3 `instanceof` 原理 |
| D 全景与陷阱 | d1 鸡生蛋的环 · d2 内置对象全景图 · d3 原型污染传播 |

学习者可逐步播放、用方向键前后切换、悬停探索原型链，也可以拖动节点、聚焦引用、折叠代码或讲解。d2 支持节点搜索与可见性裁剪。界面有 `aurora` 和 `neon` 两套主题，分享链接可还原场景、步骤和主题，`paper` 仅供 PNG 导出。

## 2026-12-15 [协作目录初始化](plans/2026-12-15-project-context.md)与本地验证

在 macOS arm64、Node.js 26.15.0、pnpm 11.15.1 下核对 `dev` 工作区，基础提交为 `bdb3f2f`。运行方式和示例深链见[接续入口](codex-context/README.md)。

| 检查 | 结果 |
|---|---|
| Codex CLI 0.172.0 的 `/init` | 识别已有 `AGENTS.md`，运行前后 SHA-256 一致。新会话可复述开工顺序、子目录约束和分支授权 |
| 文件与文档 | 已清理旧工具入口、会话文件及草图。项目工作文件名和正文扫描排除 Git 元数据与第三方依赖。核对现役文档相对链接、文件名大小写和章节锚点 |
| `node --input-type=module` 调用 `replay`、`layout` 和 `resolveLookup` | 逐场景重放 13 个初始状态和 51 个步骤。64 张图的节点、边、属性引用、焦点、路径引用和代码行范围有效，初始数据未被重放修改。b1 三次查找与预设路径一致 |
| `pnpm test --run --no-cache` | Vitest 5.0.0 通过 34 个文件、316 项测试。沙箱内出现 UnoCSS 本机端口警告，沙箱外复跑通过且无该警告 |
| `pnpm typecheck`、`pnpm lint` | 均通过 |
| `pnpm build --outDir .superpowers/sdd/2026-12-15-project-context/dist` | 构建通过。临时输出与原 `dist/` 逐文件一致 |
| `git diff --check` | 通过。开工前已有的测试文件注释和自动生成的声明文件校验值保持不变 |

## 当前待验

按分支和提交号核对 `dev`、`main` 的 [GitHub Actions](https://github.com/Hub-yang/todo-prototype/actions/workflows/deploy.yml) 检查记录。默认推送只检查。手工准备、发布和回退见[个人站点操作约定](plans/2026-12-31-baota-deployment.md#个人站点操作约定)。

- 系统 Safari、iOS 与 Android 真机、Windows 常驻滚动条、低端设备与读屏器。重点确认小尺寸控件、软键盘、手势、焦点、系统剪贴板及文件保存。
- [个人服务器部署](plans/2026-12-31-baota-deployment.md#d-公开首发)已按用户决定先上线，等待正式站真机反馈。受限预览和专用凭据暂时保留，撤除另行确认。

## 走查问题处理

已接入课程焦点、悬停恢复、按边播放和暂停。密集图用三色图例减少标签，d1 采用两组固定行，d2 与全景演示共用定位算法。九月标签面积仅作历史参考。二期已按确认规格实施，三期练习仍未立项，见[分期边界](decisions.md#分期边界)。
