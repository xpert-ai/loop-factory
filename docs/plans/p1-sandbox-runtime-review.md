# P1：Runtime Provider 的通用沙箱接线（已批准实施）

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-07。三场景提取和 P0/P6 继续实施；用户已明确回复“批准 P1，继续实施”。本页列出的通用接线纳入批准范围。

## 已确认的缺口

开源 Xpert `de2c261b8` 的 `invocation-factory.service.ts` 创建一个新的、空的
Runtime capability registry，只在宿主注册 `AgentExecutionRunnerFactoryCapability`
时注入 Runner。开源仓库没有该 Factory 的实现；实现位于 Pro Computer。
`ManagedAgentRuntimeProfile.environment` 仅允许 computer/process/sdk/service，
deployment schema 只支持 process/sdk/service。直接使用 process 会在 API 宿主执行，
不能满足 NsJail 隔离要求。

SDK 的 `SandboxProviderRegistry.create()` 是基础设施提供者契约，要求调用方传入
可信 volumeRoot、tenant、mount 等参数；它不能替代 Runtime 调用的项目授权入口。
Sandbox Jobs 是注册 Action 的短任务接口，也不适合充当交互 CLI 的持久进程调度器。
因此仅在插件中新增 Strategy，仍不能通过当前公开上下文获得已授权的 NsJail 进程。

## 建议最小平台范围

1. 在既有 managed profile / deployment 中增加显式 `sandbox` 类型；版本绑定和
   配置摘要沿用现有机制。配置由已安装 Provider 给出，不接受模型任意指定挂载根。
2. 在 InvocationFactory 的既有作用域构造路径注入一个通用沙箱进程 capability。
   宿主内部使用普通 DI，不另建 registry，不导出内部 Factory，不暴露 CQRS 给插件。
3. 宿主每次操作从持久化 Invocation 恢复 actor、绑定、会话及项目，复用已有
   SandboxConversationContext 和 volume 授权。未启用沙箱、错项目、绑定撤销均失败。
4. 复用既有 Sandbox managed-service/文件接口；NsJail 不增加 Coding 业务 RPC。

已实现接口摘要（完整类型见宿主 SDK `agent/runtime/sandbox-process.ts`）：

```ts
interface AgentSandboxProcess {
  // 调用能力已绑定 Invocation；不接受 tenant/project/volumeRoot 覆盖。
  prepare(invocationId: string): Promise<AgentSandboxReceipt>
  // 命令、环境变量和超时来自固定的 deployment；每次只提供附加参数。
  start(receipt: AgentSandboxReceipt, args: string[], checkpoint: () => Promise<void>): Promise<AgentSandboxObservation>
  inspect(receipt: AgentSandboxReceipt): Promise<AgentSandboxObservation>
  logs(receipt: AgentSandboxReceipt, maxBytes: number): Promise<{ stdout: string; stderr: string; truncated: boolean }>
  stop(receipt: AgentSandboxReceipt): Promise<AgentSandboxObservation>
  readFile(receipt: AgentSandboxReceipt, path: string, maxBytes: number): Promise<{ buffer: Uint8Array; sha256: string }>
  writeFile(receipt: AgentSandboxReceipt, path: string, content: Uint8Array, expectedHash: string | null): Promise<{ sha256: string }>
}
```

receipt 只包含 invocationId、environment instance、稳定进程引用和工作目录；不含凭据。
观察区分 running/exited/unknown，只有已确认退出及后代终止才允许取消完成。
同一 Invocation 重送必须找回原句柄，unknown 禁止重启。checkpoint 必须在发送
首次进程启动前成功；跨 Worker 恢复不依赖 API 进程内 Map。任务文件可在启动前以 create-only 写入；重入时验证字节一致，不能覆盖其他输入。
文件接口限制在该次执行获准的工作区，拒绝越界和符号链接逃逸；必要时改为复用
已存在的 scoped Files capability，而不重复实现文件存储。

## 插件负责的部分

Codex/Claude 参数与事件协议、CLI 任务启动、私有 HOME、task.md/result.json、
会话语义、结果解析和 Agent 判断全部留在 LoopFactory。平台不理解 PR、测试通过、
reviewCandidate、acceptTask 或交付报告。首期模型认证采用明确配置的连接；平台
托管模型授权必须复用现有 ModelExecution，不新增绕过授权的代理或透传整份宿主环境。

## 影响与验收

- 影响 SDK 类型、managed deployment 解析、Invocation 作用域接线和通用 Sandbox
  适配。首期不新增数据库业务表，不改变旧 Provider 或旧绑定恢复行为。
- 测试：跨租户/项目拒绝、撤销后拒绝、重复 start、启动后 Worker 丢失、日志截断、
  Runner 断线、取消后代、软链接逃逸、普通非 Coding 进程及文件任务。
- LoopFactory 再测真实 Codex 实现、独立 Agent 文件验收和产物归档；退出码不等于验收通过。
- 新 SDK 需要正式发布后才可声明独立发布兼容；本地配对源码测试须单独标注。
- 回滚禁用新增 sandbox profile，保留旧句柄观察和停止入口，不影响现有 process/
  sdk/service/computer Providers。

审核范围仅为上述通用接线。正式接受桥接、Pipeline 直接 managed Runtime、个人
Runner、Native 和 Pro 代码移植均不包含在内。
