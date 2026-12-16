# 八个案例与自由实验教学修正计划

2026-12-16 · dev · 基线 ddb8a97。对照[工作台规格](../specs/2026-12-16-prototype-workbench.md)和专项走查的原图与查询记录。见[五批验收和截图](../reviews/2026-12-16-teaching-correctness.md)。保留 H 版、现有面板与操作入口、旧链接、八例十版、三演示和十三课。范围限于走查问题，不扩展代码执行能力，不增加依赖，不提交或发布。

## 每批共用验收

按顺序由当前 Agent 实现。下文路径相对 src。先用走查输入复现，写针对行为的失败断言，用 `pnpm test --run --maxWorkers=2` 加对应测试文件名验证红绿。每批执行 `pnpm typecheck`、`pnpm lint`、`git diff --check` 并评审实际差异，检查兼容、性能和可读性，记录问题及复验。浏览器验证获准后在本机执行，缺证据的项目单列待验。观察器或案例源码变化后用 `pnpm examples:generate` 再生，普通测试验证一致性。

## Task 1 · 修正原生语义、空值与重叠连线

- [x] runtime/__tests__/trace.test.ts、core/__tests__/lookup.test.ts、components/canvas/__tests__/lessonLayout.test.ts、__tests__/prototype-workbench.test.ts 先复现 Function.length 为 0、替换 prototype 生效、null.x 未命中、item 改成 null 仍称未创建、07 两条正向边 d 相同。
- [x] runtime/observer.js 对齐替代 Function 的 length 和 prototype 描述符，继续禁止动态执行。原生比对要求 length 为 1、prototype 不可写、普通赋值后身份不变、严格赋值抛 TypeError。保留 Function.prototype.constructor 身份。
- [x] core/lookup.ts 与 components/TraceBoard.vue 区分无绑定、空值、非对象和正常未命中。禁用链尾作为查询起点，dict.x 到 null 停止。不得将普通原始值一律解释成读取报错。
- [x] components/canvas/lessonLayout.ts、ProtoCanvas.vue、ProtoEdge.vue 仅对同一对端点的重合关系分配独立端口，保留颜色和方向。验收案例 07 正反三线可辨，F.prototype 零跳、F.constructor 一跳，拖动、缩放、PNG 和旧课不回退。

## Task 2 · 联动语句、查询与回放

- [x] examples/catalog.ts 为关键帧增加可选默认查询编号与本步结果绑定，沿用已有查询和历史绑定。composables/useExample.ts、useExampleLink.ts 和 components/ExampleWorkbench.vue 区分默认跟随、用户固定与链接恢复。固定查询回退到创建前应显示尚未创建。新增关键帧用稳定链接编号，保留原步骤地址的语义。
- [x] components/TraceBoard.vue 的状态行和记录区分别说明属性命中、语句求值和调用结果。只展示已记录值，避免重复调用。长路径在原状态区保留上下文，暂停保留位置并标明暂停。通过现有卡片和文案提示自有属性新增、删除、替换，减少动效时保留静态提示。
- [x] 在 useExample.test.ts、useExampleLink.test.ts、ExampleWorkbench.test.ts、useTracePlayer.test.ts 覆盖播放期间换版本、暂停继续、查询打断、手动选择后切步、分享刷新和分段。自动播放不应因默认查询改变而中止或增加浏览历史。

## Task 3 · 八个案例的关键步骤

- [x] examples/01-object.ts、02-new.ts、03-accessor.ts、04-replace.ts 和 examples/__tests__/content.test.ts。01 分辨 x、y、z 的继承、自有和未命中。02 读取箭头 prototype 与 new 抛错分列，说明手动添加属性也不赋予构造能力。03 核对 getter 计数 1、1、2，删除只恢复访问。04 复用查询栏对照 before、after，标明 old、new、两次 instanceof 和继承到的 Object。
- [x] examples/05-inheritance.ts、06-class.ts、07-builtins.ts、08-dictionary.ts。05 区分声明、接链、实例化与删除时点。06 分清静态链、实例链及 super 的起点和接收者，分别呈现 A、7、8 的依据。07 显式解释 O、F 别名和两种指向。08 逐帧展示 false/true、true/false 及自定义 false，避免虚构执行路径。
- [x] 逐帧验证源码行、绑定、默认查询与完整链。复查原 39 帧、122 项查询以及新增组合，所有可分享旧步骤仍指向原教学时刻。浏览器检查 320 宽及桌面的讲解与当前查询。

## Task 4 · 自由实验

- [x] runtime/instrument.ts 复用 Babel 识别能静态确定的顶层简单读取，将提示随运行记录传递并校验。core/observation.ts、core/lookup.ts、composables/useExperiment.ts 优先保留有效的手动查询，否则优先简单读取，再回退已有策略。禁止额外求值、调用 getter 或跨运行复用对象身份。
- [x] core/lookup.ts、components/TraceBoard.vue、canvas/TraceCard.vue 与 runtime/observer.js 分离空字符串键和未选择状态，自选列表允许按身份选取继承的 Symbol 并保留原起点。空图也可读日志。标明无 getter 的读值和长字符串截断。只在需要选择时收集沿链的键，不在动效每帧遍历整图。
- [x] instrument.test.ts、trace.test.ts、lookup.test.ts、useExperiment.test.ts、prototype-workbench.test.ts 验证 obj.x 首次查询、用户改选、对应绑定重建、空键命中 7、两个同名 Symbol 命中第二个 2、纯日志 true、只写访问器、长值及失败恢复。实验内容不进入地址和持久化。

## Task 5 · 综合验收与评审

- [x] 全量 `pnpm test --run --maxWorkers=2`、类型、Lint、差异检查、`pnpm build`、`pnpm exec vitest bench --run src/core/__tests__/history.bench.ts`。按规格复核 5000 帧跳转、30/100 节点布局和界面响应，区分计算与浏览器耗时。保持 2 秒执行限额。
- [x] 用生产包与 Chrome 原生语句结果独立比对。遍历十个版本全部关键帧与预设，复查原 30 项末帧查找、36 跳及新增动作。检查 1366×820、390×844、320×568、568×320，连续画面覆盖启动、暂停、继续、打断、落位和减少动效。核对旧课、主题、导出及实验错误恢复。
- [x] 完整差异评审，重点排查五个风险。替代函数动态执行限制与空值误判由第 1 批覆盖，自动查询打断回放和旧链接错位由第 2、3 批覆盖，同名键身份串用由第 4 批覆盖。对新发现先复现再修复。更新 .docs/reviews/2026-12-16-teaching-correctness.md、.docs/progress.md，清理本轮临时产物，列明验收边界。

## 实施前基线

2026-12-16 在本机执行 `pnpm test --run --maxWorkers=2`，56 文件 543 项通过。类型、Lint、Git 空白检查通过。历史基准通过 6 组，500 节点 5000 步跳转 P95 为 0.055 ms，30 / 100 节点布局分别为 0.084 / 0.193 ms。统计当前目录和生成数据共十版本、39 关键帧、122 组查询。案例 07 中 Function.length 为 0、prototype 可写为 true，Node 原生对照值分别为 1 和 false。普通用例全绿没有覆盖此偏差。

旧链接回归以当前每版步骤依次对应的源码行为准。01 为 1、2、3、4、7。02 普通版为 1、3、7，错误版为 1、3。03 为 3、4、6、7、8。04 为 2、3、4、5、9。05 接链版为 3、5、6、7、9，call 版为 3、5。06 为 2、4、5、6。07 为 1、3、4、6。08 为 3、5、7、9。源码变动时按语句含义比对。
