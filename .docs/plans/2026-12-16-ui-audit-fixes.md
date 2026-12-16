# 原型链工作台走查修复实施计划

对应[20 项走查](../reviews/2026-12-16-ui-audit.md)与[案例和实验定稿](../specs/2026-12-16-prototype-workbench.md)。在当前 dev 工作区沿用 H 版、Vue Flow、VueUse 和现有工具链。保持教学数据、三种连线、手动拖动、代码隔离和实验隐私约束。范围限于原界面局部纠错，不添加业务依赖。

## 每批流程

当前 Agent 按下面顺序实施。源文件均相对 src，测试名由 pnpm test --run 后接文件名筛选。每批先复现并检查失败断言，再最小实现并重跑同一用例；样式和几何以浏览器截图、尺寸和连续帧为准。通过 pnpm typecheck、pnpm lint、git diff --check，评审实际改动和相邻状态，记录后进入下一批。不提交或推送。

### Task 1 · 先恢复控件可用性（02、03、07、12、15、16）

- [x] 在 StepPanel.test.ts、prototype-workbench.test.ts 验证 9 步当前步骤可见、1000/1000 计数、无图编辑焦点、多帧原始值可回放。复现 320 宽长键名、75 层分段与 568×320 空态。
- [x] components/panels/StepPanel.vue、styles/workbench.css 依可用宽度切换单一时间线，隔离计数样式。收折讲解时回收空间并保留展开入口。components/TraceBoard.vue、panels/ExperimentEditor.vue 和 styles/trace.css 处理编辑焦点、无效控件、长文本、安全居中、触控尺寸与分段让位。
- [x] 320、1280 宽检查 9/10/100/1000 步末尾、长键和提交按钮，短屏和旧课末句可达。检查无新增逐帧 DOM 测量。

### Task 2 · 让查询、路径与画面同步（04、05、08、11）

- [x] 在 ExampleWorkbench.test.ts、prototype-workbench.test.ts 覆盖 08 的 dict.toString、04 的 after.constructor、搜索 after 与点路径后分享状态。验证未创建、访问器、undefined 和未命中四种状态。
- [x] components/TraceBoard.vue 将查询结果与讲解分区，提示移出节点区域。查询栏只在切换和尺寸变化后滚到活动项，固定自选入口。路径点击定位，独立操作切换起点，相同预设复用。复用 canvas/ProtoCanvas.vue 的 focusNode。
- [x] 320 深链首屏可见选项，横屏恢复提示不遮挡，切查询后无上一条结果残留，路径定位不改变预设。

### Task 3 · 画布定位与阅读（01、06、09、10）

- [x] 在 ProtoCanvas.test.ts、lessonLayout.test.ts 验证查找定位和双向边标签。重现 48 对象搜索 obj44，710/711 宽切换，02、04 首帧标签与空属性标题。
- [x] components/TraceBoard.vue、canvas/ProtoCanvas.vue 在投影更新后定位命中卡片，隐藏计数接入已有搜索。依画布可用空间区分阅读和概览，阅读目标标题至少 12 px，概览允许缩小并能点选回到局部。canvas/TraceCard.vue 修正标题区，canvas/lessonLayout.ts 和 ProtoEdge.vue 局部避让标签，不放大全局间距。
- [x] 对照案例、快速演示和旧课，核对搜索、分段、拖动和重置，维持裁剪和节点上限。复查节点重叠、标签碰撞和每条边 101 点穿透深度。

### Task 4 · 统一交互与会话状态（13、14、17、18、19、20）

- [x] 用 workbench.test.ts、useTracePlayer.test.ts、useExample.test.ts 和 CodePanel.test.ts 覆盖输入控件、Esc、空格、减少动效、落位、显示偏好与 URL 回读。
- [x] components/Workbench.vue、TraceBoard.vue、panels/CodePanel.vue 共用按键判断和会话偏好。WorkbenchNav.vue、ExampleWorkbench.vue 明确课程和短版本名称。composables/useTracePlayer.ts 处理静态逐跳和完成反馈，保留自动阅读节奏。
- [x] composables/useExample.ts 仅在预设稳定后 replace，同步版本、步骤与查询，防止重置自选或反复导航。确认实验不入地址，刷新复原，后退与抽屉焦点正确。连续看启动、暂停、继续、结束和中断。

### Task 5 · 全量回归和交付

- [x] pnpm test --run、pnpm typecheck、pnpm lint、pnpm build、git diff --check 与 pnpm exec vitest bench --run src/core/__tests__/history.bench.ts。对照既有 6 组，5000 步数据跳转 P95 ≤50 ms，30/100 节点布局 ≤100/500 ms。
- [x] 重跑走查 132 个入口尺寸组合、128 个课程状态、138 个案例状态，抽查生产构建与两主题、导出、异常恢复。复测 20 项并在 .docs/reviews/2026-12-16-ui-audit-fixes.md 记录实际环境、性能、评审及待验项，更新进度，清理临时材料。

重点复查：时间线切换不丢帧号，定位早于节点挂载，查询 URL 回写循环，抽屉键盘冒泡，流光结束吞掉下次播放。上述风险依次由第 1、3、4、4、4 批负责。

## 实施前基线

2026-12-16，dev 工作区 bdb3f2f，包含工作台及案例未提交改动。默认并发 pnpm test --run 两次在 trace.test.ts:40 的 5000 步输入触发 2 秒限制，沙箱中同时有 UnoCSS 端口警告。本机 pnpm test --run --maxWorkers=2 通过 56 文件 531 项，后续用相同并发比对，不改运行时限额。pnpm typecheck、pnpm lint、git diff --check 均通过。

第 5 批基准命令通过 6 组。合成历史 100 和 500 节点、5000 步跳转 P95 分别为 0.0113 和 0.0625 ms，30 与 100 节点布局 P95 为 0.108 和 0.155 ms。仅衡量数据与坐标计算，浏览器渲染单列。
