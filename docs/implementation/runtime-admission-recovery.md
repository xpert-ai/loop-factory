# Codex Runtime 启动前拒绝与本地绑定修复

2026-12-08 手动验收暴露了一个本地初始化错误：初始化脚本创建了空 configuration 的手工 Codex 绑定；运行目录同时包含该旧绑定与平台自动解析的 managed binding。开发者选择旧绑定后，插件在获取 AgentSandboxProcessCapability 时立即失败，尚未准备沙箱、读取账号或启动 Codex。旧实现抛出普通异常，平台保存为无 handle 的 unknown。

## 已实现

- 本地旧手工绑定通过管理 API 停用；初始化脚本不再创建空配置绑定。新任务使用平台解析的 managed Runtime，其 deploymentRevision 由平台维护。
- LoopFactory Codex 在缺少沙箱能力时返回独立的启动拒绝回执及明确错误。回执绑定原 Invocation，表示启动未发生；它不是沙箱进程回执，也不是业务验收。
- inspect、cancel 和 previous-handle 恢复可读取同一拒绝回执，不创建沙箱、不读取账号、不派发任务。其他启动错误和未知进程结果继续保持原处理，不推断为未启动。
- 不修改平台权限、绑定校验、Invocation 固定目标或数据库数据。

## 验证

Runtime 插件构建、类型检查、40 项测试通过。针对拒绝路径覆盖终态证据、跨 Invocation 回执拒绝、取消、恢复后不重放、账号未获取；原有进程启动和未知结果测试保持通过。

已通过平台本地部署 CLI 更新插件并重启选定 worktree 的 API。在线核对：插件 loaded、API readiness 200、页面 200、默认 Codex 账号 ready；旧绑定 disabled，唯一启用的 Codex 绑定包含 managed deployment revision。这些检查不表示旧 Case 已恢复或端到端交付验收通过。

## 旧执行恢复边界

旧版本已经保存的无 handle unknown 不会仅因为升级插件自动修复。原平台在这种情况下不调用 Provider；停用绑定也不代表原执行已经终止。

用户已批准 [P1-ADMISSION 0.1](../plans/p1-admission-recovery-review.md)。新增可选被动核实方法，宿主只传入原目标和能力可用性查询，不提供 checkpoint、能力实现或业务 prompt。LoopFactory 只证明空配置的旧 Codex 沙箱目标无法通过启动第一步；有效部署、可用沙箱能力或其他目标均不做推断。宿主以原版本 CAS 保存证据，新的并发句柄/租约会使观察失效。40 项宿主控制与恢复测试、41 项插件测试及构建/类型检查通过；本地恢复验收通过。

## 本地恢复事实

原 Invocation 已经由原有 inspect API 收敛为带拒绝回执的 failed，原请求不变；查询确认原执行没有进程和账号占用。Task Graph 的执行状态为 failed、任务为 blocked。旧 Run 已由现有 cancel API 完成取消，随后使用稳定的新 triggerKey 经 start API 启动同一 Case/instance 的新 Run；需求与历史不变，数据库未手工更新。

恢复期间仅为原记录授权核实暂时启用旧绑定，旧 Run 结束后再次停用。新 Run 选中 managed binding，真实 Codex 执行 succeeded 且 completion evidence settled；5 条已记录命令退出码均为 0，无 CLI 错误事件或设备登录请求。使用账号 2，结束后占用释放；原账号 revision 保持 73。

任务图中新执行 succeeded、任务 review（未正式接受）。流水线的派发、实现封存、实现判断和审查输入节点已完成，独立验证正在执行。API readiness 与页面均为 200。上述结果验收了本次恢复缺陷修复；完整 SOP 的独立验证、Code Review 与最终交付仍按实际流水线结果验收。
