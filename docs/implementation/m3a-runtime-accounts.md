# M3A：账号基础、管理 View 与通用扩展

2026-12-08 更新。P5-AUTH 0.1 已获批准并已接线；本地真实登录、跨任务复用、运行中重启及取消后复用已通过，以下列出验证范围和保留项。

## 实现

- `coding-runtimes` 内新增 CodingAgentAccount、AES-256-GCM 保护存储及服务。账号以 tenant/organization/user/agent 确定，revision 条件更新防止并发覆盖；任务占用先持久化，进程确认终止后才能回收刷新结果，完成任务保留账号。组织上下文隔离不等于跨用户共享。
- 公开轻量 `contracts` / `extensions` 入口，既有生命周期/StrategyBus 发现可信贡献；来源就绪状态、Runtime 引用、文件交接和管理入口由贡献声明。未知来源无需修改核心页面，凭据不从该契约导出。来源卸载或版本变化使旧 pin 不可用，不自动换来源重跑。
- Coding Project 新派发持久化原 Runtime 和 contribution 引用；增加插件 `file_operation.runtimeBinding` 可空 JSON 列，不改平台实体。已有派发及文件格式保持可读。后续候选收集仍验证身份、路径、manifest、文件摘要及审查源一致性。
- 账号 View 使用自己的 Feature，中英文、深浅色、窄屏、分页与导航恢复；仅用户 View 提供设备登录/取消、API Key 保存和退出，模型没有认证工具。来源的管理导航使用宿主公开 View key。切换上下文会丢弃旧请求结果，输入框不回显已保存的密钥，不使用 WebStorage。
- LoopFactory 入口模板更新到 manifest 1.1.0 / graph version 2，直接连接账号管理 Feature；原模型、环境及实例绑定通过宿主发布流程保留。

## 验证

| 层级 | 结果 |
| --- | --- |
| coding-runtimes | 构建、类型检查；35 项通过，含加密/作用域、完整 Invocation 上下文投影、并发、跨服务实例持久复用、清理回执保留、生产 iframe、独立 Nest 模块发现/卸载、原 Runtime 回归 |
| coding-project | 构建、类型检查；后续 M4 修复后 18 个测试套件、149 项通过，含未知 Provider 交接、原绑定变化拒绝及协调收尾 |
| loopfactory 入口 | 构建、类型检查；12 项通过；增加自己的 View Feature，不增加模型认证工具 |
| 生产前端资源 | host harness 实际加载打包 JS/CSS；禁用 WebStorage、保存不回显、未知来源导航、缺失来源、上下文切换、窄屏深色通过 |
| 现有本地数据库与安装 View | 账号 View 接口和生产 iframe 已加载；P5 宿主增量同步成功，10 条既有对话进程记录保留 |

安装检查已修正打包与装配问题：TypeORM/Nest TypeORM 改为宿主 peer dependency；ESM 根入口增加默认导出解析条件，兼容宿主先 resolve 再 import 的加载流程。贡献通过公开 Nest 生命周期及 StrategyBus 注册，避免独立 Nest 副本的 DiscoveryModule/ModulesContainer 冲突；隔离 archive 安装验证通过。未修改宿主加载器。

DSL 技能的旧快照对当前宿主报告漂移；本次未扩展 DSL 字段，已核对当前宿主 TXpertTeamDraft、XpertTemplateContribution、requiredPlugins 和现有 middleware 字段，使用本仓库类型检查、模板结构测试及宿主实际发布验证，不以旧快照通过替代验收。

## P5-AUTH 接线与验证

- SDK 新增可选进程私有文件接口及 `PluginSandboxOperationsCapability`；宿主检查安装/加载的插件、既有用户身份和原操作记录。独立登录复用 managed-service，conversationId 可空，使用独立空工作区。没有平台账号实体、另一个 Runtime registry 或调度队列。
- NsJail 的私有文件逻辑在 `.deploy/nsjail-runner/private_files.py`，容量 64 MiB/进程，单次文件通道 4 MiB。固定进程挂载、generation、相对路径、无符号链接、摘要/CAS、单次附件、进程树停止及幂等释放有定向验证。启用存储配额时沿用既有受管长进程的拒绝策略，不绕过配额。
- Codex 登录在无业务任务的操作中进行。设备码只以有限字段返回账号 View；成功后将认证文件加密保存。业务 launcher 不再执行登录，临时 HOME 与凭据附件分开。刷新先持久化，再释放；启动前失败、API 中断和清理失败保留可恢复状态。
- 宿主 7 个套件 86 项通过，Runner Python 61 项通过；执行身份边界检查及 8 项测试通过。独立 Docker Runner 实测私有挂载不可见、64 MiB 写入上限、4 MiB 通道、取消子进程、原 generation 丢失不重放。共享 Runner 仅在确认无活动进程/控制任务后替换；两个已退出的 zombie 进程不作为活动执行，旧容器和镜像保留。
- 本地 API 经正常构建、schema apply/verify 启动。`sandbox_managed_service.conversationId` 原类型已核实为 uuid，本次仅允许 NULL；升级前后既有 10 行及 conversationId 均保留。插件隔离 archive 导入、完整 Nest 装配及生命周期通过。
- 已安装的账号 View 能发起真实 Codex 独立登录、显示设备码与到期时间。登录等待期间实际重启 API，操作数量仍为 1，原 operation/process/environment 回执及设备码保持一致；没有启动第二个 CLI。过程状态以加密 envelope 持久化，不含明文 token 字段。
- 用户完成新设备授权后，账号已实际保存为 ready；再次重启 API 保持同一账号。首个真实 Codex 进程未执行登录，完成 Python 实现及 6 项 unittest。其交接文件误用了 `evidencePaths`，严格校验将执行判为 failed/settled；账号仍回收保存并保持 ready。任务书已补充精确 JSON 示例，未放宽交接校验或改写原失败产物。
- 实测修复了完整 Invocation scope 误传入严格 CodingActor 校验的问题；Runtime 显式投影 tenant/organization/user，保留账号权限边界，并用实际 SQL 存储和完整执行上下文覆盖启动、观察及取消。插件刷新期间另一次准备被 runtime 配置版本保护拦截，未启动 CLI；后续生命周期验收固定插件版本，不把发布保护当作账号失效。

## 真实链路验收

| 场景 | 实际结果 |
| --- | --- |
| 登录持久化 | 过期尝试收尾后，用户完成新设备授权；账号保存为 ready，DB 只有加密 envelope；后续任务没有新增登录操作 |
| 三个 Codex 程序复用 | 第一个完成 6 项测试但交接格式失败，第二个用于取消，第三个成功交付；均直接使用同一已保存账号，无新设备码 |
| 运行中 API 重启 | 第二个程序的 process/environment/start time 前后一致；原 Codex、code-mode、bash 和 sleep 子进程仍在运行，没有重放 |
| 原生取消与幂等取消 | 原生任务 View 取消返回 cancelled/settled；Runner stopped、exit 143；原 4 个进程均消失。重复取消保持同一控制凭据 |
| 取消后再用 | 第三个程序实现 clamp 并通过 5 项 unittest，返回 succeeded/settled；report.md、result.json、tests.txt 均经 Project 文件 API 读取并核对摘要 |
| 状态与正式验收 | 原生任务 View 从 Invocation 显示 running/cancelled/succeeded；成功任务进入 review，产物仍是 agent-report-only，没有 formal accept |
| 账号 View | 安装后的生产 iframe 展示“账号已保存”、退出入口及无设备码；账号最终保持 ready，认证材料未进入所检查的进程日志或交接证据 |

随后三个独立 M4 Project 的开发 Assistant 也复用了同一账号，三个 Codex 程序均未执行设备登录，退出 0、Invocation succeeded/settled。最新 Case 已完成独立测试、Code Review 和原包交付；登录操作数量及身份与用户授权完成时一致，账号保持 ready。流水线层的重复唤醒、候选分类与订阅回执问题及修复记录见 [M4 进展](acceptance.md#m4-本地包交付验收进展)，这些业务校验失败没有清除账号。

自动测试中的凭据轮换覆盖“先保存有效更新、再释放私有文件、清理失败可恢复”；短时真实执行未证明供应商一定轮换过 refresh token。退出与在途退出使用合成账号验证，未清除用户刚保存的真实账号。完整多用户撤销矩阵与外部产品适配仍未验收。

外部产品适配未实现；未知合成来源证明贡献路径，无需核心环境枚举或 UI 分支。[P5-AUTH 0.1](../plans/p5-auth-private-process-review.md) 是账号功能的平台修改边界。账号基础、M4 本地包成功路径及业务返工后新轮次交付已通过；完整异常矩阵、统一入口和 feature-pr 等剩余范围在总验收记录中继续跟踪。

本地加密密钥由受保护配置持续注入；重启不重新生成。没有读取或迁移用户本机已有的 Codex 认证文件。新的登录使用独立 NsJail 操作，并将授权结果保存到 LoopFactory。
