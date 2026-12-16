# 原型链工作台 · 八个案例与自由实验实施计划

> 执行方式采用 `superpowers:executing-plans`，由当前 Agent 按任务顺序实施。每个复选框代表可核验的动作。2026-12-16 已确认功能与交互，计划已确认，七批本地实施结束，见[验收记录](../reviews/2026-12-16-prototype-workbench.md)。

**目标**　学习者可从八个案例进入同一画布，复制修改或粘贴同步 JavaScript，运行后按语句查看对象关系，并在任一帧独立推演属性查找。

**架构**　新代码和预生成案例共用一种可校验的记录格式。运行时通过 Worker 返回数据，纯函数还原历史、求解路径，Vue 只管理状态和显示。保留旧课程和快速演示的语义，不把每个新实验伪装成旧课程。

**技术栈**　Vue 3、TypeScript、Vue Router、Vue Flow、UnoCSS、Vite、Vitest。正式运行仅新增 `@babel/parser`、`quickjs-emscripten-core`、`@jitl/quickjs-wasmfile-release-sync`。编辑区先用原生 textarea 与已有只读代码栏，保留原生输入法、选区与撤销，不引入 IDE 或第二套播放器。

**依据**　[已确认规格 §§1–7](../specs/2026-12-16-prototype-workbench.md) · [H 定稿](../specs/2026-12-16-h.md) · [预研与限制](../reviews/2026-12-16-prototype-lab.md) · [现有架构](../architecture.md) · [已有走查基线](../reviews/2026-12-16-h-polish.md)。交互稿重点展示 04，其他案例和异常行为以规格正文和第七节为准。

## 全局约束

- 当前为 `dev`，计划编写时 HEAD 为 `bdb3f2f`。H 版含未提交与未跟踪文件，HEAD 不等于实施起点。执行前重新核对工作区与局部规则。不得覆盖既有改动、改 AGENTS、自动提交、推送、合并或发布。
- 按 pnpm 约定选择当时兼容的稳定版，QuickJS 两包同一发行系列。记录实际版本和锁文件差异，不升级现有依赖。保留正式目录外的预研项目作对照，正式构建、生成脚本和测试均不得引用本机绝对路径。
- 继续保持 `src/core/` 纯 TypeScript，保留 `GraphState`、`GraphPatch`、`applyPatch`、`replay`、`layout`、`resolveLookup` 的签名及不可变语义。现有 13 课数据和首页三种演示不迁成新脚本。
- 仅支持已确认的同步 Script。用户源码只在隔离运行时执行。限额按 UTF-8 源码 100 KiB、堆 32 MiB、栈 48 KiB、执行 2000 ms、外层 3500 ms、500 个对象、5000 帧、200 条日志、观察记录 1,800,000 字符，先到先停。堆限制不代表整个浏览器内存上限。
- H 薄荷、紫、橙分别对应内部原型、prototype、constructor。使用既有 token、Phosphor 图标和无障碍名。只在查找播放时流光，每跳约 1040 ms。保留 aurora、neon，paper 仅供导出。
- 分批验收。每批完成自动测试、实际差异评审、适用的浏览器检查、修复与复验。准确性、隔离或隐私失败时停止依赖任务。缺环境的验收写明待验，继续无依赖工作。改变已确认范围、关键方案或验收门槛须再确认。

## 重点评审的五种失效

| 风险 | 期望 | 对应测试 |
|---|---|---|
| 先运行 A，编辑成 B 后 A 才完成 | A 不替换 B 的图，也不解除 B 的运行状态 | T02、T10 |
| 同一行有多条语句，源码含中文、CRLF、指令序言 | 选中正确语句，严格模式与原始位置不变 | T03 |
| 自有 undefined、同名 Symbol、普通同名字符串 | 命中与缺失、键身份、展示名均有区别 | T04、T05 |
| 替换 prototype 后回退，旧别名与 getter 仍可达 | 旧身份不漂移，回放无副作用 | T04、T05、T07 |
| 旧图与新草稿共存，切换对照后复制或导出 | 旧图关联旧源码，链接复现当前对照，草稿不外传 | T08、T10、T12 |

## 交付顺序和目录

| 批次 | 依赖 | 可独立验收的结果 | 未通过时保留的可用状态 |
|---|---|---|---|
| 1 · 隔离执行 | 当前工作区基线 | T01–02，固定代码可执行、停止和恢复 | 不接入任何正式入口 |
| 2 · 观测与查询 | 1 | T03–05，04 的源码能产生正确的帧、图、路径和历史 | 不生成或发布失真的记录 |
| 3 · 八例数据 | 2 | T06–07，八例可再生，改错能被检测 | 保留最近通过校验的数据 |
| 4 · 案例工作台 | 3 | T08–09，案例可直接打开、对照、回放 | 旧首页和课程仍可独立进入 |
| 5 · 自由实验 | 4 | T10–11，复制、编辑、运行、停止、查错闭环 | 引擎不可用时继续学习案例 |
| 6 · 完整交互 | 5 | T12–13，分享、导出、大图及窄屏可用 | 禁止导出过期数据，保留局部路径 |
| 7 · 系统验收 | 1–6 | T14，生产包、性能、兼容和接续记录 | 未过项不得声明通过或发布 |

一个顺序计划即可。执行、案例和画布依赖相同记录格式，先锁定 04 的旧新原型事实，再扩充八例，避免并行发明三套数据结构。各任务列出预计改动文件，实际拆分以保持接口和验收口径为准。下文 `runtime/`、`core/`、`examples/`、`components/`、`composables/`、`pages/`、`styles/` 均相对 `src/`。每项测试文件放在被测模块的 `__tests__/`，命令写出完整路径。

### 每批共用的检查与记录

1. T01 开始前记录 `git status --short --branch`、`git log -1 --oneline`、Node、pnpm、现有文件摘要和全量检查结果。对比对象是本次开始的实际工作区，包含未跟踪文件。已有回归记录为 40 文件 422 项，预研副本的 426 项不能算正式基线。
2. 每项先写断言，按给出的命令跑红，再实现、复跑。以下代码片段是测试名与核心断言，夹具由该测试文件建立。若旧代码已通过，先证明检查能识别错误行为。所有新增防回退检查都要有负例。用测试夹具制造错误，涉及源码守卫时按项目规则临时变异、核对失败、原样恢复并复跑。
3. 每批收口运行 `pnpm test --run`、`pnpm typecheck`、`pnpm lint`、`pnpm build`。预期均退出 0、无新增未解释警告或旧测试丢失。检查 `git diff --check` 和实际新增文件，审阅本批范围、类型、取消清理、兼容与性能。无需每项提交。
4. 从 T01 起在 `.docs/reviews/2026-12-16-prototype-workbench.md` 逐批记录环境、命令、红绿证据、失败及修复、指标、待验与清理。通过后再勾选并更新进度。执行阶段浏览器验证须有该阶段授权，核对[画布观测方法](../reviews/2026-09-11-一期走查.md#观测手段先自证可信)。项目内自动验证用现有 Vitest，真实渲染单独验收。
5. 如果一批需要退回，优先关闭该批入口或恢复本批变更前的对应片段，保留前一批可运行状态与用户改动。禁止用整树重置或按 HEAD 覆盖已有 H 版。运行故障不允许降级到宿主执行。

### 贯穿所有批次的输入和输出

```text
实验源码 → Worker 解析与执行 → 受限记录 ┐
八例脚本 → 生成测试 → 内置记录文件 ─────┴→ 校验 → 历史帧 → 完整图求解 → 可见图 → 现有画布
```

- **一次运行一个身份空间**。绑定记录区分原始值、对象 ID 和不可展示的值。普通引用只用于查看和跳转。内部原型、函数的 prototype 与自有 constructor 分别投影成三类有向边，绝不合成继承来的 constructor。属性行使用显示名，求解使用独立键身份。
- **三个位置分开存**。案例位置是稳定关键帧名和查询编号，实验位置是语句帧索引，查找位置是当前帧沿边前进的进度。旧首页和课程使用自己的 step 解释，不在新路由运行旧链接监听器。暂时没有起点或属性时等待输入，不随意替换成另一个对象。
- **证据分级**。展开 `const v = obj.x` 可看到记录的 v。独立 `obj.x` 仅凭图推演，未捕获的实际返回值写「未记录」。`f(obj.x, obj.x)` 不拆解或补调。执行错误不发布半成品。正常结束但没有可见对象时清空旧图。

## 第 1 批 · 先验证执行边界

### T01　执行一个同步脚本并可靠释放资源

**文件**　新增 runtime/limits.ts、runtime/engine.ts，修改根目录 package.json、pnpm-lock.yaml。测试 `src/runtime/__tests__/engine.test.ts`。

**接口**　`runGuest(source: string, bootstrap?: string): Promise<GuestResult>`，仅隔离模块内部调用。GuestResult 为成功的有界文本或带类别、消息和可选位置的失败。

- [x] 在上述测试中固定行为。覆盖 40 MiB 分配、无限循环、深递归、抛任意值、禁止宿主 API、失败后 6*7、100 次释放。

```ts
it('前次污染不影响下一次', async () => { await runGuest('Object.prototype.x=1'); expect(await valueOfGuest('typeof ({}).x')).toBe('undefined') })
```

- [x] 运行 `pnpm test --run src/runtime/__tests__/engine.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 通过 pnpm 仅安装已选两个 QuickJS 包。复用编译模块，每次新建运行时和上下文，设置堆、栈和中断截止时间，成功或失败均释放句柄。只读取可信的有界结果，异常对象不做宿主深遍历或任意属性求值。
- [x] 复跑同一命令，要求全部通过。错误可分类、引擎崩溃可销毁重建、恢复为 42。记录释放后的内存趋势。

### T02　隔离 Worker 与在途请求

**文件**　新增 runtime/protocol.ts、runtime/runner.worker.ts、runtime/session.ts，修改根目录 vite.config.ts。测试 `src/runtime/__tests__/session.test.ts`。

**接口**　createSession(): Session，提供 `run(source: string): Promise<RunReply>`、stop(): void、dispose(): void。请求含 runId、source，响应为同编号的成功文本或失败，T04 增加记录解码，原始传输类型保持内部使用。

- [x] 在上述测试中固定行为。覆盖 Worker 初始化失败、重复停止、销毁后消息、畸形数据、源码限额前后和 3500 ms 外层超时。

```ts
it('A 的迟到消息不会结束 B', () => { lateReply(a); expect(pendingId()).toBe(b); expect(published()).toHaveLength(0) })
```

- [x] 运行 `pnpm test --run src/runtime/__tests__/session.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 配置 worker.format 为 es。仅在首次运行时创建模块 Worker，调用 T01。校验编号、类型与长度，终止旧请求并清理监听和定时器，异常后丢弃旧实例。页端无自定义引擎选项和原始执行旁路。
- [x] 复跑同一命令，要求全部通过。模拟计时器确认超时与手动停止都只结算一次。T02 在本机临时入口导入 session，用开发服务验证 Worker 的初始化、停止和恢复，记录并清理入口，T11 再验正式入口，模拟 Worker 不算上线证据。

## 第 2 批 · 以案例 04 验证真实记录

### T03　解析、支持范围和源码定位

**文件**　新增 runtime/instrument.ts，修改 package.json、pnpm-lock.yaml、runtime/runner.worker.ts。测试 `src/runtime/__tests__/instrument.test.ts`。

**接口**　instrument(source: string): Instrumented，返回注入后的 code、无冲突的 observerName、顶层语句原始范围表。范围使用一基行列和原始 UTF-16 偏移。

- [x] 在上述测试中固定行为。中文与 CRLF、use strict、注释、自动分号、同名绑定、临时死区、计算键只求值一次。模块、异步、生成器、解构绑定、Proxy、with、动态代码及不能可靠观测的间接用法必须有预期诊断或降级。

```ts
it('同一行的两条语句保留各自位置', () => expect(instrument('let a=1; a++').ranges.map(r => r.start.column)).toEqual([1, 10]))
```

- [x] 运行 `pnpm test --run src/runtime/__tests__/instrument.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 添加 @babel/parser，按 Script 语义解析，保留指令序言与原始表达式。在完整顶层语句结束后采样已初始化绑定，函数体和循环体不拆分。维护插入偏移映射。T04 完成前只验证变换与拒绝路径，不对外暴露未接好观察器的执行入口。
- [x] 复跑同一命令，要求全部通过。语法和范围错误指回原文。只接受规格 §4 的同步 Script 清单。分支、循环、try/catch、方法接收者和 super 的执行语义留给 T04 对照。

### T04　生成可验证的对象记录

**文件**　新增 core/observation.ts、runtime/observer.js、runtime/trace.ts、runtime/__tests__/vectors.ts，修改 runtime/runner.worker.ts、runtime/protocol.ts。测试 `src/runtime/__tests__/trace.test.ts`。

**接口**　`trace(source: string): Promise<TraceReply>` 组合 T01、T03。成功载荷经 Worker 校验后以有界文本传输，界面端解码一次得到 Trace，含版本、节点与边共享表、顶层帧和日志。Frame 含语句序号、源码范围、绑定、属性描述与引用索引、日志截点。decodeTrace(text: string): Trace 在进入界面前校验。

- [x] 在上述测试中固定行为。移植预研固定的 18 组语义、8 例基础向量、控制流及异常两组。比较预期、未插桩 QuickJS 与追踪后值、异常和顺序。覆盖 getter、setter 各一次、toJSON 不触发、别名、循环、原型变更、同名 Symbol、BigInt、内置对象、超限和无效引用。

```ts
it('旧实例仍连接旧原型', () => { expect(proto(before)).not.toBe(proto(after)); expect(proto(after)).toBe(ownRef(Cat, 'prototype')); expect(ownKeys(proto(after))).not.toContain('constructor') })
```

- [x] 运行 `pnpm test --run src/runtime/__tests__/trace.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 观察器作为静态文本只装入虚拟机，先捕获观察所需内建方法。WeakMap 分配运行内对象身份，独立标识 Symbol，分开记录描述符与值。仅收集顶层可达对象，限制内置展开，保留锚点和可查属性。共享未变节点和边，序列化前限制规模，接收侧验证版本、计数和引用。保留简单值和显式日志，无需 result。
- [x] 复跑同一命令，要求全部通过。28 组对照全部满足预期，污染不串次，恰好 5000 帧可回放，5001 帧、501 个对象、201 条日志与超大记录分别有可识别失败。原生对照只准用固定可信脚本。

### T05　还原历史并独立求解属性

**文件**　新增 core/history.ts、core/lookup.ts，复用 core/patch.ts、core/traverse.ts。测试 `src/core/__tests__/history.test.ts`。

**接口**　createHistory(trace: Trace, interval = 25): History，提供 length、at(index: number): FrameView。FrameView 暴露完整 graph: GraphState、绑定、位置与对应日志。lookup(frame: FrameView, query: Query): Answer。Query 含起点绑定或对象身份、带类型的键。

- [x] 增加 core/__tests__/lookup.test.ts。区分命中 undefined、缺失到 null、尚未创建、未记录，字符串和同名 Symbol 互不误命中。比较完整逐帧基准和检查点结果，覆盖首尾、空帧、旧原型、不可变输入与普通引用环。

```ts
it('回看遮蔽不再调用 getter', () => { expect(seeks([2, 1, 0, 2]).map(x => x.reads)).toEqual([2, 1, 1, 2]); expect(executions).toBe(1) })
```

- [x] 运行 `pnpm test --run src/core/__tests__/history.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 用已有不可变 patch 处理图变化，记录专有元数据独立保留。每 25 步保存共享检查点，内部索引从 0 起。构造无歧义的内部键与显示名映射，在完整图上调用 resolveLookup。普通查找返回求解路径，直接引用单独展示，不推演 super 或自定义判定内部步骤。
- [x] 复跑同一命令，要求全部通过。额外执行 `pnpm test --run src/core/__tests__/lookup.test.ts`。04 两次查询路径不同、前后切换结果稳定，旧 core 测试无变化。

## 第 3 批 · 预生成案例和教学断言

### T06　建立单一生成流程和 04 样板

**文件**　新增 examples/catalog.ts、examples/04-replace.ts、examples/generated.json，修改 package.json。测试 `src/examples/__tests__/generate.test.ts`。

**接口**　CaseDefinition 含 id、title、question、variants。每个版本含源码、稳定关键帧名到语句序号的映射、讲解、查询白名单及默认查询。`buildCases(definitions: CaseDefinition[]): Promise<CaseRecord[]>` 仅在生成测试内调用 trace。

- [x] 在上述测试中固定行为。修改一条预期 voice 或源码并确认检查能失败。校验版本、编号、查询名、关键帧与语句范围对应。

```ts
it('重新生成与随包记录一致', async () => expect(await buildCases(definitions)).toEqual(generated))
```

- [x] 运行 `pnpm test --run src/examples/__tests__/generate.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 复用 Vitest 的 Vite 转换环境读取观察器。仅在显式执行 `pnpm examples:generate` 时写入。脚本采用 `UPDATE_EXAMPLES=1 vitest run src/examples/__tests__/generate.test.ts`，生成入口在 Node 环境检查该开关，先验证全部数据再原子替换文件。生成测试用文件读取已有 JSON，首次缺失文件不得阻止生成。正常测试只比对。按固定顺序输出，排除耗时和随机标识。案例页面仅依赖生成数据和类型，不能导入引擎。生成脚本与运行时用同一份观察器，禁止手改 JSON。
- [x] 执行 `pnpm examples:generate` 两次并核对摘要一致，再复跑同一测试，要求通过且不写文件。04 可验证 before、替换、after 三个关键状态和原始行号。

### T07　完成八例并验证每个对照

**文件**　新增 examples/01-object.ts、02-new.ts、03-accessor.ts、05-inheritance.ts、06-class.ts、07-builtins.ts、08-dictionary.ts，均在 examples/。更新 examples/catalog.ts、examples/generated.json。测试 `src/examples/__tests__/content.test.ts`。

**接口**　沿用 T06 的 CaseDefinition 与 CaseRecord。对照通过 query 切换或切换完整 variant，禁止修改预生成图来模拟执行。

- [x] 在上述测试中固定行为。按下表为每例写独立命名测试，检查结果、逐帧身份和边。至少一次正向切换与返回，期望值独立于生成器。

```ts
it('每个普通查找的动画与求解器一致', () => { expect(cases).toHaveLength(8); for (const c of lookups) expect(c.traverse).toEqual(resolveLookup(c.graph, c.start, c.key).edgePath) })
```

- [x] 运行 `pnpm test --run src/examples/__tests__/content.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 补齐完整脚本、关键帧和原因。先在脚本中绑定需展示的实际返回值，再生成记录。相同关键帧名可复用位置，不可对应时回到该版本结论帧。
- [x] 执行 `pnpm examples:generate`，再跑 `pnpm test --run src/examples`，要求所有断言通过。每例都能在全新运行时单独运行，错误对照不污染主线。

| 案例 | 关键对照与通过条件 |
|---|---|
| 01 对象与链尾 | y 自有、x 继承、缺失到 null。空原型字典无 Object.prototype |
| 02 new 与箭头 | name 自有、role 共享、箭头无默认自有 prototype。独立错误对照捕获 new 的 TypeError |
| 03 访问器与遮蔽 | 原型 getter、自有 undefined、删除后再次读取，三处检查读数为 1 / 1 / 2 |
| 04 替换原型 | before 与 after 分别读取 old / new，instanceof Cat 分别为 false / true，新原型无自有 constructor |
| 05 组合继承 | 只用 call 与接上 Object.create 对照，遮蔽后恢复方法，修复 constructor 不改变内部原型 |
| 06 class 双链 | B.kind 命中 A，实例方法命中 A.prototype，super 展示接收者和已记录结果 |
| 07 内置全景 | items.map 命中 Array.prototype，核对 Object、Function、constructor 方向和 null 链尾 |
| 08 instanceof 与字典 | 对继承属性 hasOwn 为 false、in 为 true，对照普通对象和空原型字典，自定义判定标「仅结果」 |

## 第 4 批 · 案例工作台与播放器

### T08　接入路由、目录和会话位置

**文件**　新增 pages/examples/[id].vue、components/WorkbenchNav.vue、components/ExampleWorkbench.vue、composables/useExample.ts，修改 components/Workbench.vue、App.vue、styles/workbench.css、src/__tests__/workbench.test.ts。测试 `src/composables/__tests__/useExample.test.ts`。

**接口**　parseExample(id: string, query: LocationQuery): ExampleSelection。字段为 id、variant、step、q 和可选提示。App 提供本页会话的案例位置，新页面独立使用 useExample()，旧页继续使用 useStudio。

- [x] 在上述测试中固定行为。验证首访 01、直达 04、同页恢复、无效版本、重复参数和对照步骤失配。默认末帧，案例链接 step 从 1 起，进入历史时减 1。旧链接的 step 不换算。

```ts
it('未知参数安全回到结论', () => { const x = parseExample('99', { step: '-1', q: 'bad' }); expect(x.id).toBe('01'); expect(x.notice).toBeTruthy() })
```

- [x] 运行 `pnpm test --run src/composables/__tests__/useExample.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 使用 vite-plugin-pages 的 Hash 路由。保持首页默认 p1.toString()、Proto 课程目录和旧三场景，移场景选择到画布工具栏。复用导航和画布，目录列标题与问题。案例页先用 T05 渲染默认末帧、选查询和切版本。先只开放可用入口，T11 完成后再展示实验入口。八例在案例模块一次加载。
- [x] 复跑同一命令，要求全部通过。重跑 `pnpm test --run src/__tests__`。首次未加载实验引擎，直达和前进后退不闪错误场景。已加载案例模块后模拟离线切换全部八例，不承诺离线刷新。

### T09　分离语句回放与当前帧查找

**文件**　新增 composables/useTracePlayer.ts、components/QueryPanel.vue，修改 components/ExampleWorkbench.vue、components/panels/CodePanel.vue、StepPanel.vue、TracePanel.vue，后三者同目录。测试 `src/composables/__tests__/useTracePlayer.test.ts`。

**接口**　useTracePlayer(history, query) 返回 frameIndex、answer、progress、playing、jump(index)、toggleSteps()、toggleLookup()、pause()。复用 usePlayback 与 motionKey，互斥的两种播放状态最多运行一个时钟。复用现有暂停续播、倍速、循环与页面隐藏暂停逻辑。

- [x] 在上述测试中固定行为。覆盖末帧重播、暂停续播、切换查询、拖动打断、零跳、缺失至 null、隐藏页面、组件卸载与减少动态效果。源码同一行多语句可以分别选中。

```ts
it('演示查找不推进语句', () => { player.toggleLookup(); advance(1040); expect(frameIndex.value).toBe(start); expect(progress.value).toBeCloseTo(1) })
```

- [x] 运行 `pnpm test --run src/composables/__tests__/useTracePlayer.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 桌面沿用 H 左栏约 28% 的带行号代码与查找路径，起点优先保留有效查询，否则选首个用户对象和可读键。历史回退缺少绑定显示「尚未创建」。点击节点或属性切换查询。标明「运行记录 / 路径推演 / 仅结果」，getter 只显示描述符。用 StepPanel 现有按钮承载短序列，长序列改为原生范围滑块与计数，禁止渲染 5000 个按钮。
- [x] 复跑同一命令，要求全部通过。补 components/__tests__/ExampleWorkbench.test.ts 并运行 `pnpm test --run src/components/__tests__/ExampleWorkbench.test.ts`。核对代码、说明、图和实际选中帧同步，查找流光只沿 T05 的边。

## 第 5 批 · 自由实验闭环

### T10　管理草稿、历史版本与运行竞争

**文件**　新增 composables/useExperiment.ts，修改 App.vue、composables/useExample.ts。测试 `src/composables/__tests__/useExperiment.test.ts`。

**接口**　useExperiment(session: Session) 提供 draft、lastSuccess、status、diagnostic、edit(text)、loadCase(selection)、run()、stop()、leave()。成功记录保存对应源码、查询和历史。App 仅在内存保存，离开路由取消任务。`canExport` 仅在图有效且未过期时为真。

- [x] 在上述测试中固定行为。覆盖首次失败、编辑中取消、重复运行、停止、保留或替换旧草稿、对照版本复制、返回案例、成功后再失败和纯值空图。

```ts
it('编辑后不接受旧结果', async () => { edit('A'); const runA = run(); edit('B'); finishA(); await runA; expect(draft.value).toBe('B'); expect(canExport.value).toBe(false) })
```

- [x] 运行 `pnpm test --run src/composables/__tests__/useExperiment.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 同时比对请求编号和编辑版本，成功一次替换全部历史。首次复制当前对照的源码、预生成状态与查询只读预生成状态，禁止自动执行。不同草稿确认前不改路由，取消返回原处。切换视图保留内存，刷新或关闭时对未保存编辑按浏览器能力提示。
- [x] 复跑同一命令，要求全部通过。模拟快速 A/B/A 和迟到错误。离开后任务、计时器和事件监听已释放，旧图只关联旧源码。

### T11　让用户粘贴代码并看到可信反馈

**文件**　新增 pages/lab.vue、components/panels/ExperimentEditor.vue，修改 components/ExampleWorkbench.vue、components/WorkbenchNav.vue、styles/workbench.css。测试 `src/components/panels/__tests__/ExperimentEditor.test.ts`。

**接口**　实验页复用 T09 的工作台与 T10 的状态。ExperimentEditor 接收 draft、status、diagnostic，发出 edit、run、stop、load 事件。

- [x] 在上述测试中固定行为。测试首次访问空编辑器、载入和复制、仅输入不运行、Cmd/Ctrl + Enter、运行转停止、首错、旧图提示、空程序、纯值、无可见对象、错误源位置与恢复。

```ts
it('输入法合成时不运行', async () => { await key({ ctrlKey: true, key: 'Enter', isComposing: true }); expect(run).not.toHaveBeenCalled() })
```

- [x] 运行 `pnpm test --run src/components/panels/__tests__/ExperimentEditor.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 接入 #/lab 与三个正式导航入口。旧图可切回查看原版本，禁止把旧行号叠在新稿。区分语法、不支持项、异常、超时、内存、记录容量、取消、引擎加载失败，给下一步操作。对未知位置不造行号。显式日志仅展示安全摘要，输入或选区活跃时停用全局快捷键。
- [x] 复跑同一命令，要求全部通过。另跑 `pnpm test --run src/components/__tests__/ExampleWorkbench.test.ts`。开发服务和生产包各实跑 04 改值、语法错误、停止死循环再运行、加载失败后转案例。网络核查首页与案例不加载引擎，首次实验只请求单一同步 WASM。

## 第 6 批 · 分享、导出与小屏

### T12　复现案例并保护用户输入

**文件**　新增 composables/useExampleLink.ts，修改 components/ExampleWorkbench.vue、components/SharePanel.vue、components/ExportButton.vue。保留 useShareLink 的旧协议。测试 `src/composables/__tests__/useExampleLink.test.ts`。

**接口**　buildExampleLink(selection: ExampleSelection, base: string): string 与 T08 的 parseExample 对合法参数互逆。实验无分享入口，导出仅传画布容器和不含输入的文件名。

- [x] 在上述测试中固定行为。覆盖 #/examples/04?variant=base&step=3&q=before、未知值提示、复制后返回、取消导出和导出中再次编辑。用唯一测试串检查路由、浏览器存储、网络、剪贴板和导出参数。

```ts
it('分享保留当前对照', () => expect(parseBuiltLink(buildExampleLink(active, base))).toMatchObject(active))
```

- [x] 运行 `pnpm test --run src/composables/__tests__/useExampleLink.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 链接只序列化目录白名单编号。实验禁止自动外发和持久化，不记录源码、变量名或日志。仅当前成功图允许主动预览和下载，失效即取消旧预览。PNG 只包含用户预览的图，不含编辑区、日志及额外源码。保留旧课摘要和两个导出外观。
- [x] 复跑同一命令，要求全部通过。运行 `pnpm test --run src/components/__tests__/ExportButton.test.ts src/components/__tests__/SharePanel.test.ts src/utils/__tests__/exportImage.test.ts` 并补实验分支断言。人工核对下载文件和返回原主题，未实际下载时单列待验。

### T13　大图投影、触控与键盘

**文件**　新增 core/project.ts，修改 components/canvas/ 下的 ProtoCanvas.vue、ProtoNode.vue、NodeSearch.vue、lessonLayout.ts。修改 components/ExampleWorkbench.vue、components/StudioDialog.vue、styles/workbench.css、styles/tokens.css。测试 `src/core/__tests__/project.test.ts`。

**接口**　project(frame: FrameView, answer: Answer, focusId: string, limit = 30): Projection，返回可见 graph、隐藏数、当前路径片段与上下段入口。复用 useGraphFocus 和 lessonLayout。

- [x] 在上述测试中固定行为。覆盖命中在第 31 个节点、普通引用环、用户拖动后只改值、隐藏节点搜索、缩放与锁定。在 components/canvas/__tests__/ProtoCanvas.test.ts 验证缩放与定位。抽屉关闭后恢复焦点及视口由 components/__tests__/ExampleWorkbench.test.ts 验证。

```ts
it('大图只裁显示', () => { expect(view.graph.nodes.length).toBeLessThanOrEqual(30); expect(view.hidden).toBe(500 - view.graph.nodes.length); expect(joinSegments(view)).toEqual(fullPath) })
```

- [x] 运行 `pnpm test --run src/core/__tests__/project.test.ts`，确认目标行为缺失或错误能被检出。
- [x] 先完整求解再投影。当前路径优先，超长链分段，标明隐藏数量、定位与展开。仅值变化复用坐标，特殊连线先复现再调整。窄屏默认路径，短横屏当前对象加相邻一跳，代码与路径抽屉、全图切换、软键盘、安全区、44–48 CSS px 触控和关闭后焦点恢复。返回先闭面板。
- [x] 复跑同一命令，要求全部通过。运行 `pnpm test --run src/components/canvas src/components/__tests__/ExampleWorkbench.test.ts`。真实渲染检查标签、箭头、普通引用跳转、选区、键盘和触控。对照九月走查，禁止用遮挡节点换取标签指标。

## 第 7 批 · 系统验收与交付

### T14　执行可复现回归并记录剩余风险

**文件**　新增 src/core/__tests__/history.bench.ts，更新 .docs/architecture.md、.docs/decisions.md、.docs/codex-context/README.md、.docs/README.md、.docs/progress.md 与本次验收记录。测试 `src/__tests__/prototype-workbench.test.ts`。

**接口**　输入为已构建站点、各批测试和原有链接样本。输出为逐项通过、失败、待验清单及复验入口。性能采样独立于日常功能测试。

- [x] 在上述测试中固定行为。加入路由恢复、实验失败回案例和旧链接回归。先用损坏的固定案例、遗漏的一跳及已知溢出检查检测能力。

```ts
it('案例无需可用引擎', async () => { blockWorker(); for (const id of ids) await openAndReplay(id); expect(workerStarts).toBe(0) })
```

- [x] 运行 `pnpm test --run src/__tests__/prototype-workbench.test.ts`，先对损坏夹具核实失败，再恢复正确夹具。
- [x] 修复本轮范围内回归并以相同输入复验。按下方矩阵留存数据，核对每一批的依赖和产物。文档说明实际能力和限制，删除本轮无用临时物，不把临时试验数据写成正式结论。
- [x] 复跑同一命令，要求全部通过。全量检查、生产浏览器矩阵、当前工作区相对开工基线的整体评审均完成。记录可本地复核的 URL、实际通过项和待验项，交由用户本地确认。

## 最终验收矩阵

**工程和内容**　在项目根目录执行共用四项检查。确认生成数据与源码一致，所有对照回切可逆。检查自动生成声明与锁文件差异。固定样例原生对照只能使用审阅过的常量，三个引擎各比较 28 组原生、未插桩、追踪结果及副作用顺序。前一批失败用同一输入复现、修复并复跑。

**开发与生产**　分别用 `pnpm dev --host 127.0.0.1`、`pnpm preview --host 127.0.0.1`，采用各自打印的实际端口。生产预览前重新构建。开发包验证按需加载和取消，生产包覆盖下列完整路径。

| 场景 | 操作和通过条件 |
|---|---|
| H 与课程 | 首页默认查找、多实例屏蔽、内置全景、Proto 目录。13 条旧路由 × 各自初始态和教学步骤共 64 个状态，至少在 1008 和 320 各跑一遍。核对旧 mode、q、own、step、theme、前进后退、分享与 PNG |
| 案例与实验 | 八例逐个切换对照和关键帧。04 先选 after 再复制、改值运行、快速撤回、语法错后恢复、回案例。03 回放不得多读 getter，06 双链、07 大图、08 缺失值分开展示。无草稿直达实验应为空 |
| 隔离与降级 | Chrome、Firefox、WebKit 分别测超时、内存、污染、停止和交叉请求。100 次连续运行观察内存和残留 Worker。模拟 WASM 不可用、CSP 拦截、已加载后断网。记录加载失败提示和八例能否继续播放 |
| 视觉与动效 | 1512×982、1440×900、1008×706、736×900、390×844、320×568、568×320 复验 04、06、07。另验空态、错误恢复、长文、键盘、减少动态效果与快速打断。先证实页面可见、帧在推进、当前步骤正确，再从触发到落位连续观察。截图结合 DOM 和真实路径采样，核对方向、端点、无非预期穿卡、遮挡、闪帧与裁切 |
| 发布前单列 | 系统 Safari、iOS 真机和低端设备、实际部署的 CSP、WASM MIME 与缓存、长时内存、隔离安全评审。WebKit 和模拟屏不替代真机。已加载后离线可用不包含断网刷新或 PWA |

**性能**　用 `pnpm exec vitest bench --run src/core/__tests__/history.bench.ts` 记录数据层。页面另在本地生产包独立采样，注明硬件、引擎、版本、前后台、样本及缓存。各路径预热后至少 30 次，按升序取第 ceil(0.95 × N) 项。首个冷启动单列。长脚本不并入小例。严禁用仅完成数据更新的时间替代真实可操作画面。

| 项目 | 验收上限或判断 |
|---|---|
| Worker 初始化、简单脚本热执行、停止回执 | P95 分别 ≤1500、100、100 ms。另确认终止后可重启、旧消息无效 |
| 内置切换、运行小例到图、到可操作 | P95 分别 ≤200、500、800 ms。运行 04、06、07，验证节点边就绪并能响应一次查询 |
| 长历史 | 5/20、15/100、30/500、50/1000、100/5000、500/5000 节点数与更新数组合。每组逐帧对照、1000 次固定种子跳转、100 轮往返。5000 步 P95 数据 ≤50 ms、可见 ≤100 ms。另测实际 5000 语句改值和容量保护 |
| 布局与动效 | 30 / 100 节点 P95 ≤100 / 500 ms。500 节点验投影、查询、跨段与隐藏提示。记录帧间隔、长任务和流光方向，不能只报平均帧率 |

**完成条件**　七批都留有验收结论，已知范围内失败已复验，未具备环境的项目标明影响与后续动作。交付只到本地可验证状态。用户已确认计划，本轮在本地浏览器完成实施验证。
