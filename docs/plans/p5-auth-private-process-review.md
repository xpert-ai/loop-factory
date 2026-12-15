# P5-AUTH 具体接线：进程私有文件与插件后台操作

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-07 · 补丁方案 0.1 · 用户明确回复“批准 P5-AUTH 0.1，继续实施”；按本页具体范围实施。

2026-12-08：本页批准的接线已实施，真实账号保存、跨任务复用、运行中重启和取消后复用已通过本地验收；详见 [M3A 实施记录](../implementation/m3a-runtime-accounts.md)。下列必要性记录的是补丁实施前的限制，不能视为当前仍缺失的接口。

## 必要性与已核实限制

账号实体、加密、并发协调和 UI 已开始在 LoopFactory 内实现。真实账号登录与复用仍不能通过当前公开接口完成：

- `AgentSandboxProcess` 的 readFile/writeFile 只操作 Project Files 中的 Invocation 交接目录，不能承载认证材料。
- `AgentSandboxProcessService.authorize` 要求真实 projectId/conversationId/Invocation；账号 View 的登录是独立用户操作，不能伪造业务任务。
- 现有 `SandboxManagedServiceEntity.conversationId` 为必填；受管进程基础存在，但不能直接记录无对话的插件操作。

不以隐藏业务文件夹或把令牌写进普通日志解决这些限制。不导入平台私有 Service，也不在 API 宿主运行 CLI。

## 拟批准的精确范围

### A. 受管进程的私有文件附件

在公开 Sandbox 进程协议增加可选私有附件能力，并在 NsJail Provider/Runner 实现：

- `preparePrivateFiles(receipt)` 返回与原环境 generation、processId 绑定的不透明句柄及进程内固定目录。
- `readPrivateFile(handle, relativePath, maxBytes)`、`writePrivateFile(handle, relativePath, content, expectedHash)` 和 `releasePrivateFiles(handle)`。相对路径、符号链接、大小、摘要与原进程所有权均校验。
- Runner 在业务工作区之外分配独立目录，只向指定受管进程挂载；目录不进入 Project Files、Artifacts、工作区列表/归档或普通进程日志。临时 HOME 及 CLI 缓存仍与业务文件分离。
- 首期每进程私有空间上限 64 MiB，单文件通道上限 4 MiB；只有插件声明的必要文件被回收。使用现有存储预算检查，不能靠该空间绕过租户配额。
- 凭据正文只走受保护文件请求，不写进命令、持久环境配置、回执或 stdout/stderr。关闭普通 API 的相关正文日志；受管操作日志同样不得记录文件内容。
- API 重启可按原句柄观察/读取；Runner 或环境 generation 改变时不创建替代目录冒充恢复。进程停止确认且插件已收回有效更新后才能清理。

这是通用文件接口，平台不识别 auth.json、Codex、Claude、账号表或登录是否成功。将凭据交给 CLI 后，同一执行内的 CLI 子进程仍可能访问它；不宣称对同 UID 的任务代码完全不可见。

### B. 无业务项目的插件受管操作

新增公开 `PluginSandboxOperationsCapability`，只供可信服务端插件使用，复用现有 Sandbox Provider 和 managed-service 生命周期：

```ts
createScopedApi({ tenantId, organizationId, userId, pluginName }): PluginSandboxOperations
prepare({ operationId, provider }): Promise<PluginSandboxOperationReceipt>
start(receipt, { command, args, environment, timeoutMs }, checkpoint): Promise<ProcessObservation>
inspect(receipt): Promise<ProcessObservation>
stop(receipt): Promise<ProcessObservation>
```

同一 API 复用 A 的私有文件方法。命令来自已安装、已启用的 system/tenant 插件代码，不能由模型/前端直接传命令、宿主路径、镜像或任意挂载。宿主验证插件安装范围、可信用户归属及可用 Sandbox Provider；每次操作复核原记录与环境身份。插件负责 CLI 协议和账号权限，宿主只处理通用进程、文件、期限与资源。

复用 `SandboxManagedServiceEntity`：conversationId 改为可空，为插件操作在 metadata 保存版本化的插件来源、原用户范围、operationId 和环境回执；主键按作用域/插件/operationId 生成稳定 ID，唯一占位先于启动。普通对话路径仍必须有 conversationId，不能让 null 成为通配查询。没有新账号表、登录会话表、租约表或队列。

插件后台操作使用独立工作区，不加载任何业务项目或用户桌面目录。prepare 是显式创建边界；inspect/stop/read 只连接原环境，找不到则 unknown/unavailable，不能创建或重放。登录期限独立于编码任务期限。此路径不引入第二套 Agent Runtime 注册表；业务编码仍走既有 Runtime Provider/Invocation。

## 文件与部署影响

- SDK：`agent/runtime/sandbox-process.ts` 及新增通用插件操作契约；字段为可选能力，旧 Provider 行为不变。
- 宿主：`agent-invocation/sandbox/`、`sandbox/` 的通用授权、managed-service 存储/观察及模块装配；`SandboxManagedServiceEntity.conversationId` 的兼容迁移。
- NsJail：`sandbox/nsjail/` 与 `.deploy/nsjail-runner` 的私有空间、进程附件及文件协议。现有网络、实际内存、UID 与后代停止规则不放宽。
- 本地使用现有数据库增量迁移，不清库。固定新旧 SDK/Runner 兼容检查，新能力缺失时禁用相关账号执行，不静默走宿主 shell。
- Runner 升级前确认当前任务与进程，不能在未知/活动执行上直接替换容器。保留旧镜像及启动配置；回退前先结束新操作，保留插件已更新的账号材料。

## 验收与范围排除

定向验证跨用户/租户/插件拒绝、私有文件不可从业务文件 API/归档读取、路径/符号链接/大小/配额、重复启动、晚到回调、API 重启观察、取消后代、Runner 丢失不重放及旧 Provider 兼容。随后真实验证 View 登录一次、两个 Codex 程序使用同一账号、取消/重启后复用、刷新持久化和退出行为。

不包含 Pro Docker、Cloud Computer、个人 Runner、平台 Coding 账号模型、通用认证中心或远程发布。重要平台改造遵守 Xpert AGENTS.md 的明确审核要求；本方案已获批准，实施和验收进度见 [M3A 记录](../implementation/m3a-runtime-accounts.md)。
