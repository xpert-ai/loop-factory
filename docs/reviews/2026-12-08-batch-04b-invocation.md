# 第四批 B：Invocation 沙箱授权与执行接线

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-08。状态：用户批准后已提交 `7ae3225e55268a0ea0d88eef9a3693cd53795ef3`，标题 `feat(runtime): authorize invocation sandbox processes`。12 个批准 blob 保持一致，提交钩子通过，未推送。

- **代码所属仓库：Xpert worktree**。
- **代码路径：`<worktrees>/loopcoding-plan/xpert`**。
- 基线：`292a6e00b73b1f33307b4f91c1b37544235c3c51`（已批准提交的第 4A 批）。
- 本审核文档所属仓库：LoopFactory，路径 `loop-factory/`；文档未混入 Xpert 暂存。

## 本批解决的问题

已提交的 SDK 和 NsJail 适配器提供通用进程、文件和被动重连能力。本批让获得授权的 Agent Runtime Strategy 能够通过 Invocation 作用域使用这些能力，执行、观察和取消同一个进程，并交接工作区文件。

Factory 将能力注入当前调用的局部 registry，绑定持久化的原始执行身份，不注册为可任意取得的全局能力。每次操作重新校验 Invocation 的租户、组织、用户与完整 scope、启用的 Runtime binding 及其工作区、当前执行身份、Runtime 准入和会话/Project 权限。句柄与缓存都不能代替授权。

`prepare` 是显式创建环境和 Invocation 目录的入口，要求有效 sandbox deployment。首次 `start` 再校验当前固定部署，从部署取得可执行程序、环境变量和超时；其余操作只查找原环境。环境不存在时保留失败，不创建替代环境或重放业务命令。

启动先用 Invocation ID 唯一保留进程记录，再持久化 checkpoint，最后调用 Adapter。并发插入的失败方与重复启动只观察原记录；checkpoint 或启动结果不确定时不会自动重跑。取消根据实时进程证据确认退出；失联保持 unknown，不推断业务成功或任务已停止。

文件限制在 `.agent-invocations/<invocationId>`，检查相对路径、4 MiB 上限并拒绝符号链接读取；写入复用 Project 文件权限、预算及 create-only/CAS。可选私有附件校验进程与环境归属，使用已提交的通用通道。部署环境变量仅临时传给进程，不写入进程记录。

## 审查中复现并修复

四项回归先在原实现失败，再通过修复：

1. **重复启动可能先创建新环境。** 原 start 在没有私有附件时主动获取环境，写文件也走主动获取。两者改为被动查找，原环境丢失时不会隐式重建。
2. **新部署配置挡住旧进程控制。** 原每次授权都重新解析 launch deployment，导致已授权旧任务无法观察、取日志、写证据或取消。现在被动操作保留原身份与准入校验；仅准备和首次启动要求当前部署，已有保留记录的 start 先观察。新任务仍不能使用过期部署。
3. **超长命令占用不可执行的保留记录。** shell 引号展开后按 UTF-8 字节检查 256 KiB 命令上限，在 insert/checkpoint 前拒绝。
4. **工作区绑定撤销未在独立能力内直接核验。** 在服务内部显式校验 binding.workspaceIds，保证每次被动操作也执行这一约束。

另补覆盖 Factory 的局部能力注入、原执行身份、撤销授权、非受管目标兼容、并发首次启动、非 sandbox 部署拒绝、附件归属和清理时的权限检查。既有 checkpoint 失败、含糊启动、取消实时证据、文件短读及符号链接测试保留。

## 通用性和现有功能影响

- 本批无 LoopFactory、Codex、Claude、账号或 SOP 阶段分支；不识别认证文件名，不替 Agent 判断交付结果。
- 非受管目标不获得新能力。现有受管部署在局部 registry 多一个可选能力；准备/首次启动仍只接受明确的 sandbox 类型。进程操作要求 Provider 声明受管进程树终止能力，不满足时返回 Unsupported，不回退到宿主执行。
- `RuntimeDeploymentsService.prepare` 对 sandbox 不创建宿主进程目录，返回空 workspaceRoot；实际路径由沙箱 receipt 提供。现有其他部署分支保留原路径准备行为。
- Factory 新增构造依赖，并通过 AgentInvocationModule 显式导入 SandboxModule、XpertProjectAccessModule 和进程 repository。已核对所属模块导出的会话上下文与 Project 文件服务；没有使用动态查找内部服务。
- 不修改数据库 schema，不新增账号实体，不把 conversation 改为可空；进程记录复用现有表和必需 conversation。独立插件后台操作、可空会话及目录预算接线留在 **4C**；admission 恢复留在第 5 批。
- 本批未部署、未重启当前 API/UI/Runner，未重新登录或改变现有账号。不能把定向源码回归等同于本批重新完成真实 Coding 业务、完整镜像或 Pro Provider 验收。

## 确切暂存清单

以下 12 个文件均属于 Xpert worktree，路径相对上述 checkout：

| 文件 | 内容 |
| --- | --- |
| `.changeset/invocation-sandbox-process-host.md` | server-ai minor、xpert-api patch 说明 |
| `packages/server-ai/src/agent-invocation/agent-invocation.module.ts` | 静态模块、服务和 repository 接线 |
| `packages/server-ai/src/agent-invocation/invocation-factory.service.ts` | 局部能力注入 |
| `packages/server-ai/src/agent-invocation/invocation-factory.spec.ts` | 注入边界及兼容性回归 |
| `packages/server-ai/src/agent-invocation/managed/managed-runtime.service.spec.ts` | 构造夹具同步 |
| `packages/server-ai/src/agent-invocation/managed/runtime-deployments.service.ts` | sandbox 不分配宿主目录 |
| `packages/server-ai/src/agent-invocation/managed/runtime-deployments.service.spec.ts` | 部署和目录回归 |
| `packages/server-ai/src/agent-invocation/sandbox/sandbox-process.service.ts` | Invocation 沙箱进程与文件授权实现 |
| `packages/server-ai/src/agent-invocation/sandbox/sandbox-process.service.spec.ts` | 权限、启动、取消、文件与附件回归 |
| `packages/server-ai/src/handoff/runtime-messaging/runtime-reconciliation.integration.spec.ts` | 原身份恢复夹具同步 |
| `packages/server-ai/src/xpert-project/pipeline/runtime/testing/pipeline-runtime-bridge.fixture.ts` | 流水线构造夹具同步 |
| `packages/server-ai/src/xpert-project/runtime/project-task-dispatch.integration.spec.ts` | 项目任务构造夹具同步 |

暂存量：12 文件，858 行新增、3 行删除。大部分新增为新服务和测试。未包含其他未暂存实现、生成的 UI app.js/app.css、账号、数据库、运行制品或本地环境配置。

## 验证记录

提交钩子及 `git diff --cached --check` 已通过。使用从 Git index 导出的独立源码快照执行定向 Jest 回归，只复用已安装 node_modules，不带未暂存的 4C/5 代码或本机 .env。

独立快照的 8 个套件、107 项测试通过，包括进程授权、Factory、部署、Runtime 准入、后台身份恢复、沙箱会话访问、Project 文件和流水线 Assistant bridge。ts-jest 类型检查同时通过。另有 2 个 PostgreSQL 集成套件（共 150 项，含共享夹具测试）因未设置专用测试数据库 URL 而跳过，不计作通过；本轮没有新增数据库验收结果。

12 个暂存文件逐字核对工作区和实际测试快照一致；并验证快照中的 invocation-runtime、SandboxModule、conversation 契约保持 HEAD 版本，没有 4C 的后台操作和第 5 批的恢复测试文件。快照已清理，精确 blob 清单及测试日志保存在本地受保护的 staging-batch-04b 回执中，不入仓库。

建议提交标题：`feat(runtime): authorize invocation sandbox processes`。本批已按用户批准提交，未推送。
