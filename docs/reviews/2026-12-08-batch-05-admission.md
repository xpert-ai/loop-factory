# 第五批：无启动句柄的被动核实

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

所属代码仓库：Xpert worktree，路径 `<worktrees>/loopcoding-plan/xpert`。基线 `fd30d535e11066903638c5f74b41ffa81aa03aab`。

状态：用户批准后已提交 `b6a7e1e93c549d8c22ecde1f68f7e40464bf90be`，5 个文件、376 行新增均与批准 blob 一致，提交钩子通过；未推送。本文属于 LoopFactory 仓库 `loop-factory/`，不混入 Xpert 暂存内容。

## 解决的问题与批准范围

对应已批准的 [P1-ADMISSION 0.1](../plans/p1-admission-recovery-review.md)。Provider 在保存启动句柄前报错时，平台可能留下无 handle 的 unknown 记录。单凭缺少 handle 无法判断进程是否启动，原有 inspect/cancel 也不能核实并收敛这类记录。

SDK 为原有 Runtime Strategy 增加可选 `inspectUnstarted` 方法。原 Provider 若能提供与该 Invocation 绑定的启动前拒绝证据，宿主可以通过原有存储和事件链路保存 failed/cancelled；没有方法、没有证据或结果不确定时，继续保留未决状态。不会自动重试 start、创建执行环境或重发业务输入。

## 接口与执行边界

- 沿用原目标授权、固定 Provider 来源/作用域/版本和 host ownership。其他宿主拥有的执行不进入本地 Provider；已有 handle 继续走原观察路径，respond 不进入此接口。
- 仅处理没有 handle、没有 reportedOutcome，且启动租约不存在或已经过期的 unknown/running/cancelling。有效租约及不可解析租约均阻止此路径。
- Provider 收到原目标与身份的独立快照、Invocation ID、取消意图、协作式 AbortSignal 和 capability.has。接口不提供业务 prompt、能力实例或 checkpoint 权限。AbortSignal 不是强制超时或进程终止证明；受信任插件仍须遵守不执行副作用的契约。
- 只接受 failed/cancelled，必须包含 Provider 句柄及 settled completion evidence。复用原证据校验，核对 Invocation、session/run、outcome；version 2 还必须匹配宿主原先分配的执行 attempt target。拒绝缺失或串用证据，也不接受业务 success。
- 对观察时的确切 revision 执行一次 CAS。并发保存句柄、续租或其他更新使旧证据失效，返回当前记录，不把它合并进较新版本。仍使用原 Invocation Store 的持久化、事件和任务结果投递。

平台不识别 LoopFactory、Codex、Claude、账号文件或具体绑定条件。LoopFactory 的旧绑定判断属于后续插件 Runtime 批次。此接口适用于能证明启动前拒绝的其他 Provider；未实现可选方法的现有 Provider 保持原行为。

## 本轮审查修正

新增回归先复现 5 项失败，再修正三处边界：

1. 已有 succeeded/failed/cancelled reportedOutcome 的记录不能再被解释为启动前拒绝，须继续执行结果收敛，保留原结果。
2. 空字符串租约不能被当作租约不存在；空值及其他非法日期均不提供启动前核实许可。
3. 给 Provider 的 scope 使用独立副本，防止插件修改参数后干扰 CAS 失败时的原作用域读取；原目标同样保留独立副本。

对已验证的 version 2 终态，同时记录 reportedOutcome，与原有完成语义一致。上述修正限于新增恢复路径。

## 验证与现有功能影响

从 Git index 导出独立源码快照，仅复用 node_modules，没有带入未暂存的生成文件或本机环境配置。7 个套件、169 项测试全部通过，无跳过；其中新增恢复套件 20 项。覆盖 Invocation 主流程、证据校验、跨宿主控制、启动心跳/租约、投递恢复及 Factory 授权接线。

SDK `tsc --noEmit`、提交钩子和暂存 diff 检查通过。暂存的 5 个文件与实际测试快照、工作区内容逐字核对一致，修改的代码文件均不超过 1,000 行。确切 blob、测试结果和日志保存在本机 staging-batch-05 回执中，不纳入仓库。

没有新增数据库字段/实体、HTTP 接口或调度机制。本轮没有启动或重启本地 API/UI、修改业务数据库/账号或共享 Runner，也没有重新做真实账号和完整业务流水线验收。此前本地验收记录见 P1-ADMISSION 计划，不能替代本次暂存内容的部署验收。6 个无关远程 UI 生成文件保持未暂存。

## 确切暂存文件

以下路径均相对 **Xpert worktree**：

- `.changeset/passive-runtime-admission-recovery.md`
- `packages/plugin-sdk/docs/agent-runtime-admission.md`
- `packages/plugin-sdk/src/lib/agent/runtime/strategy.ts`
- `packages/server-ai/src/agent-invocation/invocation-admission-recovery.spec.ts`
- `packages/server-ai/src/agent-invocation/invocation-runtime.ts`

建议提交标题：`feat(runtime): reconcile rejected admission without startup handles`。

本批已按批准内容提交，下一批转入 LoopFactory 仓库基础结构、构建与打包工具、共享测试/UI 工具和依赖可复现性。
