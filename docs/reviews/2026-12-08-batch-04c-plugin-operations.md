# 第四批 C：独立插件后台操作与存储边界

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-08。状态：用户批准后已提交 `fd30d535e11066903638c5f74b41ffa81aa03aab`，标题 `feat(sandbox): support scoped plugin background operations`。21 个批准 blob 保持一致，提交钩子通过，未推送。

- **代码所属仓库：Xpert worktree**。
- **代码路径：`<worktrees>/loopcoding-plan/xpert`**。
- 基线：`7ae3225e55268a0ea0d88eef9a3693cd53795ef3`（已批准提交的第 4B 批）。
- 本审核文档所属仓库：LoopFactory，路径 `loop-factory/`；文档未混入 Xpert 暂存。

## 实现与授权范围

本批落实已批准的 [P5-AUTH 0.1](../plans/p5-auth-private-process-review.md) 中“无业务项目的插件受管操作”。可信服务端插件可以执行独立后台程序，无需伪造 Project、Conversation 或 Agent Invocation。平台复用已有 Sandbox Provider、受管进程记录和私有文件契约，不新增账号表、登录会话表、队列或调度器。

`PluginSandboxOperationsService` 提供已提交 SDK 中的 capability，捕获可信插件传入的 tenant/organization/user/pluginName。每次操作重新恢复用户执行身份，确认匹配的 system/tenant 安装、当前进程已加载的插件及配置有效性，再核验原记录中的版本化归属、安装 ID 和原环境回执。组织级插件不进入此入口；插件卸载或重新安装不能凭旧句柄接管原操作。

命令来自可信插件代码；这不是前端或模型任意执行命令的接口。平台检查通用资源归属，账号管理和账号权限仍由插件负责。安装记录本身不等同于用户拥有某个业务账号的访问权。

准备操作使用 owner + operationId 的稳定进程 ID，在独立工作区取得环境并保留元数据。首次启动通过 `ownerExecutionId IS NULL` 原子领取，再 checkpoint，最后启动进程。并发失败方和重复启动只观察；含糊启动或 checkpoint 失败不自动重跑。环境变量临时传给 Adapter，不持久化到进程记录。

inspect、stop、logs、私有文件读取/释放只查找原环境。不存在时保留 unavailable/unknown；释放仅在确认原环境不存在时幂等成功，权限和连接故障仍上报。取消以实时进程证据为准，平台不判断登录、编码或交付是否成功。

## 审查中修正的边界

1. **私有文件与普通进程解耦。** 原实现获取环境时无条件要求私有文件能力。现在普通进程只要求受管进程及进程树终止能力；私有文件操作或携带附件的启动才要求该能力。缺失能力时明确拒绝，不回退到宿主执行。
2. **禁止空会话扩大 ORM 查询。** 在普通会话入口的数据库读取前拒绝 null、undefined、空白 ID，避免 TypeORM 忽略空条件后匹配无会话后台记录。
3. **后台工作区不能经匿名下载入口暴露。** `plugin-operations` 加入既有受保护目录检查，覆盖直接 URL 和文件打开后的真实目标路径；通过公开目录的符号链接也不能绕过。测试先复现未被拒绝的访问，再验证 403 和拒绝读取。
4. **目录隔离和预算。** 普通及显式 legacy-flat 布局都保留每用户/操作目录；对路径穿越、缺失作用域和用户预算拒绝补充测试。存储策略仍归平台，不因后台操作或私有附件而豁免。
5. **国际化和结构。** 新错误加入 en/en-US/zh-Hans；负载 schema 放在独立 feature 文件。已有 Controller 测试超过仓库 1,000 行限制，将注册路由用例原样提取到专用 cases 文件，新增保护用例也在日常测试入口运行。

普通进程缺能力、空会话和匿名路由问题均有修复前失败日志。并发领取、安装变更、原环境丢失、checkpoint 失败和环境变量不落库也有定向覆盖。

## 数据库与现有功能影响

`ISandboxManagedService.conversationId` 与实体改为 `string | null`，实体列明确为 nullable uuid；原会话外键及删除级联不变。独立操作在 metadata 中保存带版本的操作来源、用户范围、安装 ID 和环境回执。普通会话操作仍必须提供 ID，后台行不会出现在这些会话查询中。

该表不属于 SQL-owned 表清单，沿用平台现有的普通 TypeORM schema 同步。本批没有增加另一套迁移入口。独立 PostgreSQL 测试从 NOT NULL 旧约束开始，检查生成的变更包含 DROP NOT NULL、没有 DROP COLUMN/TABLE，验证旧行保留和会话删除级联；同一测试验证真实 JSON 元数据保存和并发 CAS。

旧 `onModuleInit` 的 lost 标记仅作用于有会话的活动服务，独立后台行保留原状态并依赖原环境实时观察。普通会话服务仍保持原重启处理。

**回退限制：** 新版本产生 null 会话记录后，旧版本重新收紧 NOT NULL 会被这些记录阻止。不能直接依赖旧版自动同步回退；需要另行迁移处置，本批不会为回退删除记录。

现有 SDK、host/service 等执行分支不增加 Coding 规则。平台只增加通用插件进程能力和私有存储边界；不引用 LoopFactory、Codex、Claude、Pro Docker 或 Cloud Computer，也不识别认证文件名。未来 Provider 通过已声明的通用能力扩展；本批不宣称已完成外部 Provider 验收。

## 验证与暂存

暂存 21 个文件，1434 行新增、198 行删除，包含新服务、schema、单元/数据库/DI 测试、Controller 路由用例提取和配套语言资源。

提交钩子通过；从 Git index 导出独立源码快照，只复用 node_modules，不带本机 .env 或第 5 批未暂存的 admission 改动。独立快照的 8 个套件、119 项测试全部通过，无跳过，包含 2 项真实 PostgreSQL 测试；SDK `tsc --noEmit` 与 ts-jest 类型检查通过。21 个暂存文件逐字核对工作区和实际测试快照一致，新增/修改的代码文件均不超过 1,000 行。

验证范围覆盖独立插件操作、Nest 注入、真实数据库约束与并发领取、旧会话服务、实际注册的文件路由、Volume 隔离与预算，以及已提交的 Invocation 沙箱回归。确认快照中的 Runtime Strategy 和 Invocation runtime 仍为 HEAD 内容，没有带入第 5 批恢复测试。精确 blob 清单和日志保存在本地 staging-batch-04c 回执中，不入仓库。临时快照、数据库容器及其本地凭据均已清理。

数据库测试使用独立临时 PostgreSQL 16 容器、随机 loopback 端口、临时存储和独立 schema；没有修改现有业务数据库、账号、API/UI 或共享 Runner。测试夹具保留真实受管服务实体和 Repository，外键关联的非本功能实体使用最小夹具；这不等同于完整平台启动、真实账号登录、完整镜像或新业务流水线验收。

清理了两个未追踪的旧混合 Changeset 草稿，其内容已经分别由第 2/3/4 批的正式 Changeset 覆盖；未删除任何已提交发布说明。第 5 批的 SDK admission 接口及恢复逻辑仍未暂存，6 个生成的远程 UI 文件也保持原状。

建议提交标题：`feat(sandbox): support scoped plugin background operations`。本批已按批准内容提交，未推送。

## 确切文件清单

以下路径均相对 Xpert worktree：

- `.changeset/plugin-sandbox-background-operations.md`
- `packages/contracts/src/ai/sandbox-service.model.ts`
- `packages/server-ai/src/i18n/en-US.json`
- `packages/server-ai/src/i18n/en.json`
- `packages/server-ai/src/i18n/zh-Hans.json`
- `packages/server-ai/src/sandbox/plugin-operations/plugin-operations.module.spec.ts`
- `packages/server-ai/src/sandbox/plugin-operations/plugin-operations.postgres.spec.ts`
- `packages/server-ai/src/sandbox/plugin-operations/plugin-operations.schema.ts`
- `packages/server-ai/src/sandbox/plugin-operations/plugin-operations.service.spec.ts`
- `packages/server-ai/src/sandbox/plugin-operations/plugin-operations.service.ts`
- `packages/server-ai/src/sandbox/sandbox-managed-service.entity.ts`
- `packages/server-ai/src/sandbox/sandbox-managed-service.service.spec.ts`
- `packages/server-ai/src/sandbox/sandbox-managed-service.service.ts`
- `packages/server-ai/src/sandbox/sandbox-volume-routes.cases.ts`
- `packages/server-ai/src/sandbox/sandbox.controller.spec.ts`
- `packages/server-ai/src/sandbox/sandbox.controller.ts`
- `packages/server-ai/src/sandbox/sandbox.module.ts`
- `packages/server-ai/src/shared/volume/volume-write-budget.spec.ts`
- `packages/server-ai/src/shared/volume/volume-write-budget.ts`
- `packages/server-ai/src/shared/volume/volume.spec.ts`
- `packages/server-ai/src/shared/volume/volume.ts`
