# 项目协作目录初始化计划

**目标**　让下一次接手能从项目规则找到现役资料，并复现教学场景基线。

**依据**　[项目接续与协作目录](../specs/2026-12-15-project-context.md)

**实现**　沿用现有 Markdown 目录和 pnpm 脚本。在当前 `dev` 工作区整理未提交的协作文件，保留 Vue、TypeScript、Vue Flow 和 UnoCSS 的现有实现。

## 验收重点

检查旧入口和忽略目录里的会话产物、全局索引的目标、大小写敏感的链接、分支授权的保留情况、已有源码变更的完整性。

### Task 1: 整理协作入口并核实教学基线

- [x] 核对根目录规则和旧记录，检查失效路径，记录现有源码改动的校验值。
- [x] 清理已确认的停用文件。按确认稿更新 [AGENTS.md](../../AGENTS.md)，在现有路径保留[接续入口](../codex-context/README.md)。
- [x] 运行 `/init`，确认保留已有规则。在新会话核实开工入口和分支约定。
- [x] 按实际调用链核对[架构](../architecture.md)、[文档索引](../README.md)和[进度](../progress.md)，逐步重放全部场景并检查引用。
- [x] 运行 `pnpm test --run --no-cache`、`pnpm typecheck`、`pnpm lint`、`pnpm build` 和 `git diff --check`。复查链接、残留、源码校验值和工作区状态，结果写入进度。
