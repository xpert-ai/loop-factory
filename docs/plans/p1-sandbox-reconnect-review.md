# P1 补充：API 重启后的已有沙箱连接（已实施并完成本地验收）

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-07。用户明确批准本补充，并要求完成本地重启恢复、取消和任务状态同步验收。原 P1 已批准的 Invocation 授权、停止语义和业务边界保持；实施结果在本页及验收记录中追加。

## 修复前的实际复现与影响

在专用验收项目创建一次 `loopfactory-codex` Invocation，确认真实 NsJail 进程正在等待设备登录后，只重启本地 Xpert API，Runner 保持运行：

1. API 恢复 ready，五个插件均为 loaded。
2. 原 Invocation 查询返回 HTTP 503 / ProviderUnavailable；服务列表显示 lost。
3. 通过现有 Runner 的认证只读接口检查相同 runtimeId/processId，进程仍为 running，startedAt 未变。
4. 现有服务日志接口内部调用 `resolveConversationSandbox`，重新填充缓存后，原 Invocation 恢复 running，原句柄未变。
5. 随后从 Invocation cancel 接口取消，返回 cancelled / settled；Runner 同一进程 stopped，退出 143。重复取消复用原停止凭据。

测试没有完成新的设备授权，没有模型编码，也没有再次派发。验收中的日志调用只能证明原因和辅助安全收尾，不能作为生产恢复方案：该路径调用 create，丢失环境时可能创建空环境。

## 源码原因

- `SandboxAcquireBackendHandler.find()` 只读取当前 Node 进程中的 `instances` Map。
- `SandboxConversationContextService.findExistingSandbox()` 使用该查找；新 P1 的 inspect/stop/readFile/logs 都选择此被动路径，以避免观察时创建环境。
- SDK `ISandboxProvider` 只有 create/destroy 等接口，没有“连接已存在环境且禁止创建”的表达。
- NsJail 的 runtimeId 已由可信租户、工作对象、挂载根和保护模式确定；Runner 的 `GET /v1/runtimes/:id/services` 可确认现有环境，404 与连接故障可区分。
- 现有 P1 单测只更换 scope wrapper，mock 始终返回 sandbox，不能替代真实的空缓存恢复测试。

因此不能在 LoopFactory 插件中修复：Runtime Strategy 只能调用获准的 Invocation capability，不能自行取得宿主挂载根、Runner 凭据或基础设施 Provider。

## 已实施的最小变更

### 公开契约

为 `ISandboxProvider` 增加可选方法：

```ts
/** Connect an existing authorized environment without creating or restarting it.
 * null means confirmed absence; transport and authorization errors must propagate. */
findExisting?(options: SandboxProviderCreateOptions): Promise<T | null>
```

方法只接收宿主已有的可信创建上下文，不接收 Agent 提供的挂载、身份或命令。新增方法可选，旧 Provider 无需实现；无此能力时仍返回未找到，不退回 create。

### 宿主内部

1. 将 `SandboxAcquireBackendHandler.find()` 变为异步：先查缓存；缺失时由对应 Provider 的 findExisting 被动连接。沿用原 workspace/storage-budget 装配，不另建 registry。
2. NsJail Provider 使用与 create 相同的身份计算和健康/保护能力检查，通过已有 GET 接口确认 runtime 存在后构造 backend；确认 404 返回 null，超时/403/5xx 原样失败。整个方法禁止 POST/DELETE、执行命令或重新创建 runtime。
3. 保留每次 Invocation 的身份、Project/Assistant、binding revision 和当前权限检查，以及 receipt 中 environment/process 身份比较。观察到原进程不存在时仍返回 unknown，不能重放或声称取消成功。
4. 现有服务列表和 P1 观察路径可共同使用此连接能力。日志/终端/显式启动的既有创建行为不在本补充中改写；不改变服务启动时的既有 lost 标记策略。

## 影响与排除项

- 涉及 SDK sandbox Provider 类型、宿主 SandboxFind/Acquire 路径、NsJail Provider 及定向测试。
- 无数据库 schema 变化、无权限扩大、无 Runner 协议/镜像/资源/网络变化。
- 不加入 Coding、PR、测试判定或文件业务语义，不修改 P2/P3/P4。
- 修复目标是原 P1 已要求的跨 Worker 恢复；由于需要补充既有 Provider 公共契约，按平台审核规则再次提交这一明确增量。

## 验收与回退

单测覆盖：空缓存重连、无 findExisting 的旧 Provider、真实缺失返回 null、断网/拒绝不降格为空、无创建副作用、错误 scope/receipt 拒绝、同一进程的重复观察和取消。

本地再次使用独立 Invocation：等待设备登录 → 重启 API → 首个 Invocation 查询直接观察原进程（中间不调用日志/终端/启动）→ 取消 → Runner 原进程及后代终止 → 重复取消。以实际调用次数证明没有第二次启动。保留当前真实成功编码与审查记录，不重建数据库。

修复前的测试直接使用 Invocation 控制端点，终态证据只覆盖 Invocation 和 Runner；旧任务 REST 详情仍显示 queued/submitted。本次补充验收改用原生 ProjectTask 控制与运行态读取路径，结果见下节；没有直接改写任务或数据库。

回退该可选方法及调用接线即可恢复原行为；已有业务数据、进程句柄和报告保留。回退前先停止新派发并处理当前在途执行。本地配对 SDK 仍不声明已经公开发布。

## 2026-12-07 实施与本地验收结果

用户明确批准后，在 Xpert worktree 完成可选 `findExisting` 契约、异步 SandboxFind 接线及 NsJail 只读重连。连接复用创建时的可信身份计算、Project Content 保护检查、Volume 文件能力和存储预算；缓存额外区分 tenant/environment，空结果不缓存。没有更改 Runner、数据库 schema 或业务状态规则。

定向测试共 **8 suites / 94 tests 通过**：Acquire、NsJail Provider、Invocation SandboxProcess、ConversationContext、ManagedService、NsJail backend、ProjectTask Invocation 投影和执行控制。覆盖旧 Provider、空缓存、环境缺失、403/5xx/其他 404/断网、只发 GET、身份边界、取消及状态投影；此数不与此前重叠测试累加。

使用原本地数据库与同一 Runner，创建一个独立任务、一次 Codex Invocation，在设备授权等待阶段执行验收；不需要新的用户登录或模型回合。

| 检查 | 实际结果 |
| --- | --- |
| 重启恢复 | API 经标准 build → schema apply → verify → serve 重启。首个 Invocation 查询直接返回 running；期间未调用日志、终端或启动接口辅助连接 |
| 原进程身份 | 重启前后 Invocation handle、runtimeId、processId、startedAt 全部相同；Runner 在 API 停机期间保持运行 |
| 原生任务控制 | 通过平台 Project Task View 的 `cancel-attempt` 取消当前精确执行，返回 cancelled / settled；Runner 同一进程 stopped，exitCode 143 |
| 幂等取消 | 再次调用相同控制入口，停止凭据（包括 receiptKey 和 observedAt）保持一致；仍只有一条执行记录 |
| 状态同步 | 原生 `task-detail`、`task-graph` 与 task relations 的同一次执行均为 cancelled，invocationStatus 一致。取消前原生任务详情显示 running |
| 环境恢复 | API 3000、Cloud 4200 可用，五个 LoopFactory/迁移场景插件均 loaded；保持原数据库和原 Runner |

状态语义：取消的是一次执行，业务任务仍为 `todo`，未自动放弃任务、重试、交付或正式接受。旧 CRUD 任务详情保留持久化的 queued/submitted 字段，不适合作为即时执行状态来源；原生运行态视图、任务图和关联执行列表已经验证同步。本补充没有重写旧 CRUD 契约。

机器作用域 ID、原始响应及断言结果保存在受保护的本地 `runtime-reconnect-*` 验收记录中，不纳入仓库。真实验收通过身份、启动时间和唯一执行记录核对无重放；只读重连的 HTTP 方法限制另由 Provider 测试验证。该结果覆盖 **API 重启、原 Runner 存活**；不将 Runner 丢失、完整跨租户/撤权矩阵或已登录编码期间的全部故障场景声明为完成。
