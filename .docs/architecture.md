# 架构综述

快速演示和旧课程继续使用预设图与 GraphPatch。八个案例和自由实验使用观察记录，复用同一套 Vue Flow 画布和播放时钟。站点仅讲原型链。

## 从脚本到图

- `#/examples/04` → `ExampleWorkbench.vue` → `TraceBoard.vue`。案例目录在 `src/examples/catalog.ts`，脚本和关键帧在各自的编号文件中。修改后执行 `pnpm examples:generate`，检查 generated.json 的差异，再跑 `pnpm test --run src/examples`。普通测试只验证生成一致性。离线切换从已加载的案例模块读取，冷启动仍需要站点资源。
- `#/lab` → `useExperiment` → `session` → `runner.worker`。App 提供当前文档的唯一实验会话，创建会话不会下载引擎。用户运行才启动 Worker。运行编号与编辑版本共同防止旧响应覆盖输入。离开实验终止任务，草稿留在内存。
- `instrument.ts` 用 Babel 解析 Script，在顶层语句结束处插入快照。QuickJS 先在新上下文装入 `observer.js?raw`，再执行脚本。观察器以描述符和运行内对象身份记录可达图，函数体与循环内部没有独立帧。直接修改观察依赖的内置方法不保证受支持。异常、停止或限额中断不交付部分历史。
- `decodeTrace` 在传输两端检查共享表、引用和帧。每帧已经含节点索引和边集合索引，因此检查点可以直接还原共享表，保持旧 patch 接口不变。`lookup` 调用完整图的 `resolveLookup`，之后 `project` 决定展示哪一段。普通引用只做跳转。时间轴与逐跳播放分别调用 `usePlayback`，同时只有一个运行。
- 分享只允许案例的 id、variant、step、q。实验禁止写入链接、存储和日志服务。PNG 预览只接收当前画布。用户可见的对象名和属性值会按画布原样进入 PNG。

详见[功能规格](specs/2026-12-16-prototype-workbench.md)和[验收记录](reviews/2026-12-16-prototype-workbench.md)。

## 工作台入口

[首页](../src/pages/index.vue)与[课程](../src/pages/s/%5Bid%5D.vue)共用 [Workbench](../src/components/Workbench.vue)。左上 Proto 打开按需加载的课程目录。课程仍按原编号，从第 0 步开始。[首页场景](../src/scenes/studio.ts)依据当前图用 `resolveLookup` 算出每个表达式的实际路径，显式引用按对应边展示。界面从 1 标记检查点，链接里的 `step` 表示已经走过的边数，省略时显示结果。另有 `mode`、表达式序号 `q`、屏蔽开关 `own` 和主题 `theme`。

[useStudio](../src/composables/useStudio.ts)协调路由、讲解和选中状态。课程播放读取 `focus` 和 `traverse`，演示把每条路径边映射到一个步骤。[播放时钟](../src/composables/usePlayback.ts)单独提供逐帧进度，边组件按序号计算当前比例。暂停保留位置，手动跳步直接落位，页面隐藏时暂停，卸载释放时钟。静态星轨仅随画布尺寸和主题重绘。

## 跟一次属性查找

打开 `#/s/b1?step=2&theme=aurora`。此时图中有实例 `p1`、`Person.prototype` 和 `Object.prototype`，要解释的是为什么 `p1.say()` 能调用到方法。

1. [场景页](../src/pages/s/%5Bid%5D.vue)从[注册表](../src/scenes/index.ts)选取 [b1](../src/scenes/b1-lookup.ts)，首次渲染前解析步骤和主题。
2. [播放器](../src/composables/usePlayer.ts)用 `replay(scene, 2)` 还原图。第 0 步是初始状态，第 2 步对应 `steps[1]`。这一节的三步共用同一张图，讲解、代码行和查找路径随步骤变化。
3. [查找算法](../src/core/traverse.ts)沿 `proto` 边走一跳，在 `Person.prototype` 找到 `say`。[场景测试](../src/scenes/__tests__/b1-lookup.test.ts)用算法结果核对预设的 `traverse`，页面使用这份预设路径驱动连线动效。
4. [悬停探索](../src/composables/useExplore.ts)使用 `protoChain` 高亮从起点到链末端的全部节点。它回答“这条链通向哪里”，与属性查找命中即停的用途不同。

## 分层

```
工作台 → useStudio → usePlayer → replay → GraphState → ProtoCanvas → Vue Flow 自定义节点和边
                  ↘ 当前步骤 → CodePanel、StepPanel、查找路径
```

- **`src/core/` 使用纯 TypeScript。** 补丁重放、分层布局和查找路径可以直接在 Node.js 里测试。
  [ESLint 配置](../eslint.config.js)拦截 Vue、Vue Router、VueUse 和 Vue Flow 导入，浏览器全局 API 依赖还需在评审中检查。
- **`src/scenes/` 保留 13 个独立课程数据文件和首页演示生成器。** 每个场景都有对应的
  `__tests__/*.test.ts` 断言内容正确性（见下文「测试分层」）。
- **`src/components/canvas/` 集中管理 Vue Flow。** [ProtoCanvas](../src/components/canvas/ProtoCanvas.vue)负责节点拖动、视口适配、聚焦与裁剪。搜索由工具栏唤起，节点数达到 12 后，课程与演示在测量完成时开启可见性裁剪，案例和实验还要求缩放比例至少为 0.5。坐标重排或重置拖动位置时暂时关闭裁剪，等待一次 Vue 更新，避免屏外节点因保留旧坐标而在恢复全景和导出时缺失。见[重排回归记录](reviews/2026-12-30-v1-release.md)。

## 数据模型

```ts
interface PropRow { key: string, value: string, kind: 'data' | 'accessor' | 'internal', refTo?: string }
interface ProtoNode { id: string, label: string, kind: 'function' | 'plain' | 'prototype' | 'instance' | 'null', props: PropRow[], meta?: { builtin?: boolean, collapsed?: boolean } }
type EdgeKind = 'prototype' | 'proto' | 'constructor'
interface ProtoEdge { id: string, source: string, target: string, kind: EdgeKind, sourceHandle?: string }
interface GraphState { nodes: ProtoNode[], edges: ProtoEdge[] }
interface Step { title: string, narration: string, codeRange?: [number, number], patch: GraphPatch[], focus?: { nodes: string[], edges: string[] }, traverse?: string[] }
interface Scene { id: string, title: string, code: string, initial: GraphState, steps: Step[] }
```

两个刻意的设计：

- **`ProtoNode` 没有 `position`。** 坐标由布局层计算，不属于数据模型。数据里一旦混进坐标，
  场景作者就会开始手调像素，布局算法随即失去唯一真相的地位。
- **`PropRow.refTo` 指向被引用的节点。** 属性行用 `key` 注册连接点，边的 `sourceHandle` 与该键匹配。点击属性行时用 `refTo` 聚焦目标。

### 场景 = 初始图 + 一串 patch

第 n 步的图由[重放函数](../src/core/patch.ts)生成。先将步数限制在有效范围内，再把每一步的补丁按顺序展开。

```ts
scene.steps.slice(0, n).flatMap(step => step.patch).reduce(applyPatch, scene.initial)
```

后退时重放到上一步即可。分享链接携带场景、步骤和主题，拖动位置和折叠状态留在本地组件。切换场景时，[深链同步](../src/composables/useDeepLink.ts)在播放器重置之后还原目标步数。

`GraphPatch` 的八种操作刻意保持最小，只覆盖场景演进真正需要的动作：
`addNode` / `removeNode` / `updateNode` / `addEdge` / `removeEdge` / `addProp` / `updateProp` / `removeProp`。

## 已固化的 core 接口

改这几个签名会波及全部 13 个场景与画布层，动之前先看清楚：

```ts
function applyPatch(graph: GraphState, patch: GraphPatch): GraphState  // 不可变
function replay(scene: Scene, step: number): GraphState
function layout(graph: GraphState, opts?: LayoutOptions): Map<string, Point>
function graphBounds(positions: Map<string, Point>, cell?: { width: number, height: number }): Bounds
function protoChain(graph: GraphState, startId: string): string[]
function resolveLookup(graph: GraphState, startId: string, key: string): LookupResult
```

首页三种构图和课程 d2 使用 [studioLayout](../src/components/canvas/studioLayout.ts)，端口、箭头和标签依赖实际卡片尺寸。d1 以最终图的两组构造函数位置固定各步坐标，当前图只展示已经出现的关系。课程的[分层布局算法](../src/core/layout.ts)只用 `proto` 边算深度。纵轴表示链深，链末端在上，实例在下。[课程画布布局](../src/components/canvas/lessonLayout.ts)将函数与原型相邻放置，紧凑视图每行最多两列，跨层引用通过行列间隙绕行。连线、箭头与流光共用实际卡片边界。面板在图外，画布根据 `graphBounds` 和边界留白调用 `fitBounds`。拖动偏移相对布局坐标保存。选中时记录返回视口，跨断点重排时补偿选中卡片的位置差。修改面板宽高时也要核对画布让位，参考[一期走查](reviews/2026-09-11-一期走查.md)。

## 目录职责

| 目录 | 职责 |
|---|---|
| [`src/core/`](../src/core/) | `types` / `patch` / `layout` / `traverse`，纯函数，可在 node 中直接测 |
| [`src/scenes/`](../src/scenes/) | 13 个场景数据 + `index.ts` 注册表（含 A/B/C/D 分组） |
| [`src/components/canvas/`](../src/components/canvas/) | `ProtoCanvas` / `ProtoNode` / `ProtoEdge` / `NodeSearch`，Vue Flow 全部用量在此 |
| [`src/components/panels/`](../src/components/panels/) | `CodePanel` 示例代码、`TracePanel` 路径或步骤、`StepPanel` 讲解与播放器 |
| [`src/composables/`](../src/composables/) | `usePlayer` / `useTheme` / `useDeepLink` / `useShareLink` / `useExplore` |
| [`src/styles/tokens.css`](../src/styles/tokens.css) | 三套主题的 design token，UnoCSS 的 `theme.colors` 全部指向它 |
| [`src/utils/exportImage.ts`](../src/utils/exportImage.ts) | 将当前视口克隆至离屏容器，附上表达式或课程名与当前步骤结论，使用当前主题或 `paper`，按需加载 `html-to-image` 生成 2 倍 PNG，取消或结束后移除副本 |
| [`src/pages/`](../src/pages/) | `vite-plugin-pages` 自动路由，默认演示、`s/[id]` 课程、`examples/[id]` 以及 `lab` |

旧课程仍直接使用 `Scene`。实验执行和图投影分别在 `runtime/` 和 `core/`，两种内容共用 `GraphState`。

## 测试分层

| 层 | 测什么 | 怎么测 |
|---|---|---|
| `core/` | patch / layout / traverse 的纯函数行为 | Vitest 单测，TDD 先写测试 |
| `scenes/` | **内容正确性**——每个场景至少一条关键帧断言 | `replay(scene, n)` 后断言边的存在性 |
| 组件层 | 交互、链接还原、布局、动效与异常恢复 | `@vue/test-utils`，链路计算不重复测 |
| 设计语言 | 图标只用 `i-ph-*`、不内联 SVG、类名是字面量 | [`src/__tests__/design-language.test.ts`](../src/__tests__/design-language.test.ts) 守卫 |
| 视觉 | 双主题人工走查 | 一期不上视觉回归 E2E，见 [`reviews/`](reviews/) |

场景层的断言是本项目最有价值的一条测试策略：一个原型链教学站最致命的失败不是不好看，**是讲错了**。
