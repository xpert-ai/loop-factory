# 第四批 A：NsJail 宿主适配与被动重连

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-08。状态：用户批准后已提交 `292a6e00b73b1f33307b4f91c1b37544235c3c51`，标题 `feat(sandbox): reconnect scoped nsjail process adapters`。21 个文件的批准 blob 全部保持一致，提交钩子通过，未推送。

- **代码所属仓库：Xpert worktree**。
- **代码路径：`<worktrees>/loopcoding-plan/xpert`**。
- 基线：`33d8f2c1b061a6feba730c3908db4728277b502a`（已批准提交的第 3B 批）。
- 本审核文档所属仓库：LoopFactory，路径 `loop-factory/`；未混入 Xpert 暂存。

## 分批与依赖

第 4 批按依赖拆为 4A、4B 和 4C。本批实现已批准 P1 重连、P5-AUTH 以及 3B 显式进程模式的底层宿主适配，依赖已提交的 3A/3B 契约。4B 审查 Invocation 作用域授权和执行接线；4C 审查独立插件操作、可空 conversation 存储及其模块装配。

本批不依赖尚未暂存的 4B：从 Git index 导出独立源码快照执行测试，快照没有 4B 的新增文件与宿主接线。它复用已安装依赖，没有复制本机 `.env`、数据库或账号材料。

## 实现与边界

1. `SandboxFindBackendCommand` 的空缓存查询可使用 Provider 的可选 `findExisting`。旧 Provider 仍只查缓存；没有该能力不会退回 `create`。连接错误不能当作环境不存在。
2. 缓存区分租户、工作对象、执行环境和会话；会话不传入基础设施 Provider。并发连接不同会话不会覆盖对方的缓存项。重新连接的 NsJail backend 重新绑定原工作区文件适配器和存储策略。
3. NsJail 使用与创建时相同的身份计算和保护能力检查，通过 GET 确认原 runtime。只有原 runtime 的明确缺失返回 null。缓存命中只复用 backend 对象，不代表资源授权或进程仍然存活；上层仍须授权并观察。
4. 对接 3B 的 `startupMode`。进程模式启动前检查独立 `processStartup` 能力，旧 Runner 不支持时明确拒绝；普通服务保留默认行为。进程模式及携带原附件的启动均不进入环境重建。日志读取、停止、私有文件操作也不创建环境或重放命令。
5. `processPrivateFiles` 能力存在时才暴露私有文件适配器。校验句柄结构和环境/进程归属、相对路径、4 MiB 通道上限、规范 Base64、摘要及 create-only/CAS 写入。私有文件直接调用原 runtime，不进入业务工作区文件 API。
6. 复用现有存储策略。宿主返回强制预算时，仍拒绝无法执行预算约束的无界受管进程和私有文件准备/写入；没有假定 64 MiB tmpfs 就可以绕过租户预算。读取与释放可以用于收尾。

这些修改只处理通用沙箱、进程、文件、作用域和资源政策。代码不判断 LoopFactory、Codex、Claude、认证文件名称、流水线阶段或业务验收结果。账号管理与 CLI 协议留在插件；上层授权留在 4B 原有责任域，不通过缓存或句柄授予权限。

## 审查发现并修复

- **释放误报成功。** 原宿主将所有 HTTP 404 当作附件已经释放，未知路由或不兼容代理也会被吞掉。先补回归并复现失败，再给 Runner 的附件缺失返回明确 `private_attachment_unavailable` 错误码；宿主只接受该明确缺失或原 runtime 的明确缺失。无关 404、403、网络故障均保留。Runner 自己处理正常重复释放。
- **出站进程引用未提前验证。** prepare 在 RPC 前校验 process ID；同时补齐返回的进程/环境/目录/generation 验证、Base64、文件大小与写入回执边界。
- **错误文本。** 新增私有附件错误使用既有 i18next 入口和三份语言资源，保留原错误原因，不输出文件正文。
- **类型兼容。** 暂存快照的 ts-jest 检查发现宿主非 strict-null 配置下 Zod v3 将字段推断为 optional；在严格 schema 解析边界恢复具体句柄类型，未使用 `any` 或放宽 schema。

Runner 的四个配套文件属于上述错误码修复，因此和宿主一起进入本批；没有改写已提交的 3B。

## 现有功能影响复核

用户随后询问兼容性，本次只读复核未改变 21 个暂存 blob，也未提交。结论不是零行为变化：

- 普通 execute、终端、业务文件和 HTTP/SSE 预览的数据协议与本批前一致；正常普通服务未声明新模式时仍走原默认路径。相关回归已包含在 103 项中。
- API 重启后的服务列表可以从空缓存连接到仍在运行的原服务；Runner 不可达或拒绝访问时，查找可能直接失败，不再仅因空缓存给出 lost。这会改变异常情况下的页面表现和请求延迟。
- 底层日志读取和停止不再自动重建缺失 runtime，直接保留缺失错误。现有管理服务的日志/停止入口仍先调用主动的 resolveConversationSandbox；本批没有把这些旧入口全部迁移为被动查找，因此不能把底层保证扩大到完整旧管理入口。
- 新增 executionEnvironment 元数据会触发现有 Shell 中间件的环境提示注入。除了 Linux 和进程树终止能力描述，该现有提示还包含安装、后台进程、Coding CLI 和认证使用说明；这些文案并非本批新增，但本批会让 NsJail 用户获得这些提示，可能影响 Agent 的选择。不能将普通 Shell 路径描述为完全无行为变化。
- 旧 Provider 不必实现 findExisting；共享缓存现按租户/环境分开。该兼容分支已有单测，但没有完成 Xpert Pro Docker 或第三方 Provider 的实际应用验收。
- 新的进程模式需要配套 Runner；缺能力时拒绝。强制存储预算限制属于原有约束的延续，不应理解为本批才限制原本允许的普通执行。

现有验证支持主要路径兼容，尚不足以保证所有旧应用零回归：103 项宿主回归不等于全部应用端到端验收；本批也未单独验证新增环境提示对真实模型决策的影响，或覆盖普通服务重启的全部异常时序。此前“未发现阻塞”限定在已审查和已测试的路径。

## 确切暂存文件

以下 **21 个文件全部属于 Xpert 仓库**，路径相对上述 worktree。合计 **747 行新增、61 行删除**，含格式规范化。

```text
.changeset/nsjail-host-process-adapter.md
.deploy/nsjail-runner/private_files.py
.deploy/nsjail-runner/runner.py
.deploy/nsjail-runner/test_runner.py
.deploy/nsjail-runner/verify_private_files.py
packages/server-ai/src/i18n/en-US.json
packages/server-ai/src/i18n/en.json
packages/server-ai/src/i18n/zh-Hans.json
packages/server-ai/src/sandbox/commands/find-backend.command.ts
packages/server-ai/src/sandbox/commands/handlers/acquire-backend.handler.spec.ts
packages/server-ai/src/sandbox/commands/handlers/acquire-backend.handler.ts
packages/server-ai/src/sandbox/nsjail/nsjail-private-files.spec.ts
packages/server-ai/src/sandbox/nsjail/nsjail-private-files.ts
packages/server-ai/src/sandbox/nsjail/nsjail-process-startup.spec.ts
packages/server-ai/src/sandbox/nsjail/nsjail-runner.client.spec.ts
packages/server-ai/src/sandbox/nsjail/nsjail-runner.client.ts
packages/server-ai/src/sandbox/nsjail/nsjail-sandbox.provider.spec.ts
packages/server-ai/src/sandbox/nsjail/nsjail-sandbox.provider.ts
packages/server-ai/src/sandbox/nsjail/nsjail-sandbox.spec.ts
packages/server-ai/src/sandbox/nsjail/nsjail-sandbox.ts
packages/server-ai/src/sandbox/nsjail/nsjail.types.ts
```

Changeset：server-ai minor、API patch、Runner patch。本批无依赖锁、SDK、数据库 schema 或 UI 逻辑变更；三份语言资源用于宿主错误提示。旧的混合 Changeset 保持未暂存，待 4B 整理去重。

## 验证证据与限度

| 验证 | 结果 |
| --- | --- |
| 暂存源码快照的宿主定向测试 | **8 suites、103 项通过**：Runner client、Provider、sandbox、私有文件、启动模式、Acquire/Find、现有会话沙箱上下文、现有 managed-service 服务。ts-jest 对涉及的 TypeScript 做类型检查 |
| 404 缺陷回归 | 修复前稳定失败：预期拒绝但实际 resolved；修复后通过，并覆盖明确缺失、授权失败及连接故障 |
| Runner 定向测试 | **65 项通过**：test_runner、test_private_files、test_service_startup |
| 独立真实 Runner | 健康检查、实际私有挂载隔离、64 MiB 容量、4 MiB 通道、退出码、取消后代、generation 丢失、明确缺失错误码均通过 |
| 独立性与清理 | 实测源码来自暂存快照，相关源码摘要与 index 一致；临时容器已删除，无共享业务卷、账号或宿主发布端口 |
| 暂存检查 | 完整 pre-commit 与 diff 检查通过；21 个文件的审批 blob 已记录，尚未提交 |

真实探针沿用现有本地基础镜像并只读覆盖本批源码；临时容器限 1 GiB/1 CPU，使用 Docker Desktop 支持的本地模式，每 Jail cgroup v2 关闭。这验证实际文件隔离与取消，但不等同于完整镜像构建或生产 Linux 的 cgroup v2/OOM/密度验收。

本次未重新部署或重启共享 Runner/API，也未发起新的用户业务任务。历史真实 API 重启、原进程观察与取消证据见 [P1 重连验收记录](../plans/p1-sandbox-reconnect-review.md)；它不能代替本批源码快照测试，也不代表 4B 授权实现已完成本轮审核。

宿主和 Runner 应配套升级。旧 Runner 的未知 404 保持失败，不能伪装释放完成；缺失 `processStartup` 时拒绝新进程模式。启用强制存储预算的环境不应据本批宣称已支持无界进程及私有写入。

未发现本批范围内的剩余阻塞问题。建议提交标题：`feat(sandbox): reconnect scoped nsjail process adapters`。等待用户批准本批后提交，不推送。
