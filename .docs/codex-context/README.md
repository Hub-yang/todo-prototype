# todo-prototype 接续入口

这个中文教学站用分步对象图解释 JavaScript 原型链。学习者可以停在一行代码，沿图追踪一次属性查找。写博客时可以分享该步骤，或导出浅色配图。

## 开工

读完[项目规则](../../AGENTS.md)后，按[文档索引](../README.md)定位任务，核对[进度和待验项](../progress.md)。在仓库根目录运行 `git status --short --branch` 和 `git log -1 --oneline`，以本地实际结果判断分支与未提交改动。

## 本地运行

已安装依赖时直接执行 `pnpm dev`。全新检出时先运行 `pnpm install --frozen-lockfile`。以 Vite 输出的地址为准，以下片段接在站点根路径后面。

| 入口 | 观察重点 |
|---|---|
| `#/examples/04?variant=base&step=3&q=before` | 第三关键帧替换 Cat.prototype，旧实例仍命中旧对象。回到末帧切换 after，再复制到实验 |
| `#/lab` | 空白会话粘贴同步代码，显式运行。测试草稿保护、停止、错误后恢复与仅画布导出 |
| `#/` | 重播 p1.toString()，在 Object.prototype 命中即停。左上 Proto 打开四组课程 |
| `#/?mode=shared&q=1&own=1&step=1` | p1 的自有 say 不影响 p2 调用共享方法 |
| `#/?mode=map&q=3&step=1` | 对照 Array.prototype 与 ap.constructor 的引用方向 |
| `#/s/a2?step=0&theme=aurora` | 从初始图逐步观察 `new` 如何创建实例、设置原型和返回对象 |
| `#/s/b1?step=2&theme=aurora` | `p1.say()` 沿一条边命中 `Person.prototype`。前后两步分别展示自身命中和整条链未命中 |
| `#/s/c2?step=5&theme=neon` | 对照类继承中的构造函数链与实例原型链 |
| `#/s/d2?step=3&theme=neon` | 检查 16 个节点下的搜索、聚焦和画布适配 |

## 验证入口

[案例与实验验收](../reviews/2026-12-16-prototype-workbench.md)列出 7 批结果、浏览器与性能边界。案例脚本变更后运行 `pnpm examples:generate`，测试通过再交付。

[H 版细节走查](../reviews/2026-12-16-h-polish.md)记录了课程布局、聚焦与图片导出的修复和复验。[H 版走查](../reviews/2026-12-16-h.md)记录了回归范围、性能样本和仍需本机确认的项目。

- `pnpm test --run` 运行 Vitest。只看一节课时可用 `pnpm test --run src/scenes/__tests__/b1-lookup.test.ts`。
- `pnpm typecheck`、`pnpm lint` 和 `pnpm build` 分别检查类型、代码规范和生产构建。
- 组件测试使用 happy-dom。验收画布的几何和动效时，按[一期走查的观测方法](../reviews/2026-09-11-一期走查.md#观测手段先自证可信)先确认页面可见、动画帧正常、步骤正确，再看实际画面。
