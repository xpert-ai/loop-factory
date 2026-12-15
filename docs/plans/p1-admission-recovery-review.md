# P1-ADMISSION 0.1：未启动且无句柄的 Runtime 恢复

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

状态：用户于 2026-12-08 审核通过并已落地；原无句柄执行恢复、任务图终态同步与旧 Run 取消已通过本地验收。同一 Case 的新 Run 已完成真实 Codex 执行并进入独立验证，完整业务交付另行验收。

## 已确认的问题

本地验收遗留手工 Runtime 绑定缺少部署配置。旧版 LoopFactory Codex 在第一步获取沙箱进程能力时抛错，尚未准备沙箱、读取账号或启动进程。平台将异常保存为 `unknown`，没有 handle。现有 inspect/cancel 在没有 handle 时直接返回，因此当前 Case 无法得到终态。

停用旧绑定和修复插件的启动拒绝回执可以防止新任务再次进入此状态，但不能修复已持久化的旧记录。不得把所有无 handle 的 unknown 都当作未启动，也不得通过重新调用 start 或直接改数据库状态恢复。

## 已批准的精确平台补丁

1. SDK 的 `IAgentRuntimeStrategy` 增加可选 `inspectUnstarted` 被动观察接口，接收原始固定的 Runtime target、operationId 和受授权的 context。不得调用 start、prepare、账号 attach 或创建进程。
2. 宿主仅在原 Invocation 没有 handle、启动租约已结束、原 Provider 仍能按原 scope/plugin/version 定位时调用此接口。权限验证保持不变。没有实现该接口或无法证明结果时，保留 unknown。
3. 观察结果继续使用现有 `AgentRuntimeObservation`、Provider completion evidence、CAS 版本和原有事件/投递链路。无新数据库字段、实体、HTTP 接口或平台 Coding 规则。
4. LoopFactory 仅对已确认的旧 Codex 沙箱绑定缺少部署配置、且沙箱能力不可用的情况返回“启动前拒绝”回执。其他未知情况不做推断。回执明确表示没有启动进程，不表示业务任务完成。

## 验收边界

- 有有效启动租约、已有 handle、目标/权限变化、Provider 不匹配时不得走该恢复路径。
- 普通未知启动结果保持 unknown；不重发任务、不新建沙箱、不更换账号。
- 旧记录恢复后，原 task execution 和流水线通过现有观察/事件机制同步结果；保留原失败历史。
- 新执行通过正常 Runtime 发现和明确的失败重试/返工入口派发，绝不修改原 Invocation 的固定 target。
- 回归测试覆盖无接口、租约保护、带 handle、拒绝回执身份、取消与观察，以及不重复启动。

## 与已授权工作的关系

插件侧启动前拒绝回执、纠正本地初始化脚本以及停用遗留绑定属于当前修复。新增 SDK Provider 方法和宿主调用属于新的公共恢复接口，须按 Xpert AGENTS.md 单独审核后实施。

## 实施与本地验证

- 新增接口只提供原目标/Invocation 身份、取消意图、AbortSignal 与 capability.has；不暴露业务 prompt、能力实现或 checkpoint。返回值仍使用原有 Observation 与 completion evidence。
- 宿主控制与恢复 40 项测试、插件 41 项测试通过；SDK/插件构建及插件类型检查通过。
- 原 unknown（revision 2）通过原有 inspect API 成为带拒绝证据的 failed（revision 3）；原请求和绑定快照不变，无沙箱进程，无账号占用。
- 旧绑定仅为原记录授权核实暂时启用；终态同步与旧 Run 取消后重新停用。没有直接更新数据库状态。
- Task Graph 显示原执行 failed，任务 blocked；旧 Run 通过现有 cancel 接口完成取消。原 Case、instance、需求和历史保留，通过现有 start 接口创建一次带稳定 triggerKey 的新 Run。
