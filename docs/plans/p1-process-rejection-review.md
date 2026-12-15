# P1-PROCESS-REJECTION 0.1：明确未启动与未知结果的收敛

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

状态：用户于 2026-12-08 明确批准，代码已实施，本地原任务取消与账号复用验收通过。业务交付回归单独记录于[单插件首次使用](../implementation/unified-first-use.md)。

## 复现与影响

已提交的宿主按 `startupMode: process` 请求一次性进程，本地共享 Runner 仍是早期镜像，健康检查没有 `processStartup`。客户端在发送启动请求前明确拒绝。Runner 日志只有健康检查、私有文件准备和读取服务列表，没有启动 POST，也不存在该进程。

宿主已经保存进程预约，NsJail adapter 将拒绝写成 failed/exitCode=1，但缺少真实进程退出证据。被动观察正确地不相信这个模拟退出码，却只能得到 unknown；取消也在 unknown 时提前返回。账号已经附加，因而持续占用。账号登录本身未失效。仅升级 Runner 能避免新拒绝，不能合法地将原 unknown 标记为结束。

## 拟修改的最小通用边界

所属仓库：**xpert**；插件结果处理属于 **loop-factory**。

1. 为一次性进程明确区分“已退出”“可证实未启动”“启动结果未知”。使用公开、可判别的结构化状态，不借用退出码、错误文案或 Coding 字段。只在启动请求发送前的确定性拒绝上记录未启动原因；网络超时、连接中断、权限变化仍保留 unknown。
2. 原进程取消支持在原 runtime/generation 内收敛未启动预约：Runner 在现有进程锁内检查同一 processId，存在进程则停止并确认退出，不存在则持久保存不可再次启动的取消墓碑。相同 ID 后续 start 必须拒绝。只依据持久状态及锁内结果返回未启动/已取消，不把普通 404 当作终态。
3. 宿主在原权限、原环境和原 Invocation 范围内请求该取消，并通过原有 Observation、CAS、completion evidence 和 Task/Pipeline 同步终态。环境丢失、generation 不符或 Runner 不支持时保持 unknown；不得创建替代环境或重放命令。
4. LoopFactory 只在上述证据成立后收集/释放原私有附件、解除原账号占用，再返回 failed/cancelled。账号与 Coding 语义留在插件内。不新增账号、授予新权限或重登。

不新增业务数据库实体、HTTP 管理入口或平台 Coding 逻辑。可能涉及现有 Runner 服务停止响应、SDK 进程观察/managed-service 状态契约、NsJail adapter、Invocation sandbox service，以及插件 Codex 的状态处理。精确字段以类型检查和并发测试确定，语义不得超出以上范围。

## 验收要求

- 确定性启动前拒绝与发送后的网络未知分别覆盖，不能混同。
- start/cancel 并发下最多启动一次；取消墓碑不允许后续启动，同 ID 原进程不重放。
- 已运行/已退出进程、普通 managed service、无私有附件进程保持既有行为。
- 旧 Runner、原 runtime 丢失、权限撤销和 generation 错配不能假成功。
- 本次原 Invocation 通过公开取消接口收敛，账号仍可复用；Task/Pipeline 同步失败/取消，保留原历史。之后通过正常重试入口重新验收。

## 审核原因

这是对既有 P1 启动/取消状态契约的补充，原审批没有覆盖“取消未启动预约并留下禁止启动的证据”。Xpert `AGENTS.md` 要求重要平台修改先说明必要性、方案和影响并获得明确审核。因此先提交本方案；插件配置检查、单包装配和配套 Runner 验证可以独立继续。

## 实施与本地验收

- SDK 增加 `not_started` 判别结果，原因限定为启动前拒绝或取消；不伪造进程退出码。宿主将证据保存在既有进程记录的 metadata 中，不增加业务表。
- 一次性进程在启动前固定原 runtime generation；观察和取消均校验它。Runner 在原进程锁内写入并同步取消记录，阻止相同身份再次启动。启动结果不明、并发启动尚未完成、原环境丢失或 generation 不符继续保持未知。普通 managed service 仍可停止后重启。
- LoopFactory 收集原私有附件后解除原账号占用。对本次早期 Runner 上的旧任务，使用原附件的停止证明与释放约束收敛；附件读取或释放失败时不宣称已取消。
- 本次原 Invocation 经公开取消接口进入 `cancelled`；Task graph 同步取消，原 Pipeline 通过原生取消接口结束。历史保留，没有修改业务数据库状态或重放原进程。
- 两个保存的 Codex 账号仍在，默认账号释放后已被同一 Case 的新 Run 正常复用；新的真实 Codex 任务已成功产生文件交接结果，无需重新登录。
- 配套 Runner 先在独立容器验证，再确认共享 Runner 空闲且无私有挂载后切换。环境、持久卷和已批准资源限制保留，旧容器保留为恢复条件。单独覆盖无私有附件取消、重复取消、取消后重放拒绝及 generation 错配。

本项完成不代表所有 Runner 故障或账号生命周期组合均已验收，也不代替独立验证、Code Review 和交付节点的业务结果。
