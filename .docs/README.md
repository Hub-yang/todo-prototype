# 项目文档索引

从[接续入口](codex-context/README.md)启动项目并定位示例，再看[当前进度](progress.md)。开发约束和提交规则集中在根目录 [AGENTS.md](../AGENTS.md)。

| 要处理的事 | 先看哪里 | 需要核对什么 |
|---|---|---|
| 个人服务器部署（当前方向） | [GitHub Actions 与宝塔计划](plans/2026-12-31-baota-deployment.md)、[前期制包验收](plans/2026-12-31-independent-deployment.md#第-1-步本地验收记录) | [正式站](https://proto-js.huberyyang.site/)已上线。[首发记录与待验项](plans/2026-12-31-baota-deployment.md#d-公开首发)包含当前版本、回退目标与真机范围。自动发布关闭 |
| 以后纳入工作室时再评估 | [站点设计与例外](specs/2026-12-30-studio-deployment.md)、[原接入计划](plans/2026-12-30-studio-deployment.md)、[首批接入记录](reviews/2026-12-30-studio-ad.md) | 保留 A～D 成果，暂停 E～H。正式纳入后再核接入、授权与迁移条件 |
| V1.0 本地候选与上线准备 | [执行计划](plans/2026-12-30-v1-release.md)、[交付与回退](reviews/2026-12-30-v1-release.md)、[真机清单](reviews/2026-12-30-v1-local.md) | 区分本地包和正式包，按摘要核对产物、站点配置、升级与回退，跟进真实环境 |
| 发布前复验与接手 | [专项计划](plans/2026-12-29-release-acceptance.md)、[逐轮记录](reviews/2026-12-29-release-acceptance.md)、[重跑方法](reviews/release-tests/README.md) | 核对自由实验限制、三内核结果、首帧与导出证据及真实发布环境待验项 |
| 核对案例讲解与实验查询 | [教学修正计划](plans/2026-12-16-teaching-correctness.md)、[复验及截图](reviews/2026-12-16-teaching-correctness.md) | 核对旧步骤编号、自动跟随、记录与路径的区别，防止教学和回放不一致 |
| 接续原型链自由实验 | [已确认规格](specs/2026-12-16-prototype-workbench.md)、[七批实施计划](plans/2026-12-16-prototype-workbench.md)、[独立预研](reviews/2026-12-16-prototype-lab.md) | 看[七批验收](reviews/2026-12-16-prototype-workbench.md)，核对生成数据、隔离、回放、旧链接和待验边界 |
| 复查工作台 UI | [20 项走查](reviews/2026-12-16-ui-audit.md)、[修复计划](plans/2026-12-16-ui-audit-fixes.md)、[逐项复验](reviews/2026-12-16-ui-audit-fixes.md) | 核对小屏阅读、搜索定位、回放与真机待验范围 |
| 验收 H 版细节 | [优化计划](plans/2026-12-16-h-polish.md)、[走查与复验](reviews/2026-12-16-h-polish.md) | 课程连线、视口恢复、键盘与 PNG |
| 接续 H 版工作台 | [定稿](specs/2026-12-16-h.md)、[五批计划](plans/2026-12-16-h.md)、[本地验收](reviews/2026-12-16-h.md) | 核对三种演示、课程目录、播放与待验项 |
| 理解场景、播放器和画布 | [架构综述](architecture.md) | 确认步骤重放、查找路径和图形坐标各由哪层负责 |
| 调整教学内容或产品范围 | [决策记录](decisions.md) | 区分预设课程、八例、自由实验和仍未立项的练习，保留博客分享与导图场景 |
| 调整布局、边标签或浮层 | [一期走查](reviews/2026-09-11-一期走查.md) | 先看标签遮挡节点与标签相互重叠的取舍，避免只优化单项指标 |
| 验证画布效果 | [观测手段先自证可信](reviews/2026-09-11-一期走查.md#观测手段先自证可信) | 排除后台标签页暂停动画、截图过时或深链未还原造成的误判 |
| 追溯最初的设计和实现 | [原始设计](archive/2026-09-10-prototype-chain-visualizer-design.md)、[核心与画布](archive/2026-09-10-prototype-chain-visualizer-core.md)、[场景内容](archive/2026-09-11-prototype-chain-scenes.md) | 归档保留当时的排期和路径，实施前按现有代码核实 |

## 协作目录

| 目录 | 内容 | 示例 |
|---|---|---|
| [specs/](specs/) | 目标、范围、已确认的设计和验收条件 | [项目接续与协作目录](specs/2026-12-15-project-context.md) |
| [plans/](plans/) | 实施顺序、改动位置和验证方式 | [协作目录初始化计划](plans/2026-12-15-project-context.md) |
| [reviews/](reviews/) | 走查环境、证据、结论和遗留问题 | [一期画布走查](reviews/2026-09-11-一期走查.md) |
| [archive/](archive/) | 一期原始材料，保留文中的历史路径 | [初版产品设计](archive/2026-09-10-prototype-chain-visualizer-design.md) |
