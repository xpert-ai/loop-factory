# Coding CLI 文件交接

当前为配对 P1/P5 宿主源码的私有预览。独立协调 Assistant 使用 Project Tasks 的实时 Runtime 目录委派 implementation，内置 `loopfactory-codex` 在获准的 NsJail 环境执行。它不在 API 宿主进程运行编码命令。

每次 Invocation 先持久化任务文件和进程句柄，再启动 CLI。Coding Agent 自主实施、验证和修复，在该次执行目录提交 `report.md`、身份绑定的 `result.json` 和有界证据文件。Provider 校验身份、路径、大小和摘要，保留 Agent 声明的 `completed`、`blocked` 或 `needs_input`；这些声明不构成平台正式接受或人工批准。

进程退出与业务结论分开呈现。缺失报告或证据不得当作成功交付。恢复只观察原句柄，启动结果未知时不重放；取消只有在确认进程及后代退出后才完成。外部推送、PR、发布和部署仍需相应授权。

账号在 [Coding Agent 账号 View](coding-agent-accounts.md) 完成一次独立设备登录并加密保存。业务 Invocation 通过进程私有附件接收必要认证文件，不再发起登录；完成、失败或取消后回收有效更新，保留默认账号。HOME 与 TMPDIR 位于该次执行的临时目录，CODEX_HOME 位于业务工作区之外的 64 MiB 私有附件。凭据不进入 Project Files，登录有自己的期限，不占用编码任务超时。

[账号实体与存储](../../plans/coding-agent-auth-architecture.md)、服务及管理 View 均归 coding-runtimes，不增加项目授权或租约实体。已有[通用扩展契约](../../plans/runtime-auth-extension-design.md)支持可信贡献声明 Runtime、来源及文件交接；新派发固定原引用和版本，缺失贡献不能静默切换。未知合成来源已通过验证，具体外部产品适配未实现。身份、路径、版本和摘要校验继续适用。

网络复用现有沙箱规则。宿主 TUN VPN 的 Fake-IP 可能落入沙箱禁止的非公网网段；应调整 VPN 的 DNS 模式，使所需域名返回真实公网地址，再在 jail 内验证。不能因为 Docker 容器可访问宿主代理就推断 jail 也可访问。

已验证真实账号登录、多个 Codex 程序复用，以及取消后新的 clamp 实现、5 项 unittest 和有效文件交付。Project Files 读取的 report/result/tests 三份证据与 Provider 摘要一致，Invocation 为 succeeded/settled，任务进入 review。此前的 V8 地址空间问题经单独批准的本地资源调整解决，实际内存仍限 2 GiB。完整验证范围及历史问题见 [M3A](../../implementation/m3a-runtime-accounts.md)；项目看板和原生流水线导航已完成本地验收，完整软件包 SOP 继续验收。

通用被动重连接口的[补充方案](../../plans/p1-sandbox-reconnect-review.md)已获批准并完成本地验收：真实 CLI 等待设备授权时重启 API，首个 Invocation 查询直接恢复 running，原句柄、进程与启动时间不变，无需通过日志或终端辅助连接。随后经原生任务视图取消，Invocation 为 cancelled / settled，Runner 原进程退出；重复取消复用同一凭据，没有再次派发。NsJail 重连只读既有环境，缺失或连接故障不触发创建或重放。此项验证 API 重启且 Runner 存活，不代表全部故障恢复矩阵已完成。

任务运行态详情、任务图及关联执行列表同步显示该次执行已取消；业务任务仍待处理，未自动放弃、重试或正式接受。旧 CRUD 详情中的持久执行字段不是即时运行状态来源。

## 云电脑项目文件交接

在 Pro 的系统租户安装 Agent Runtimes、LoopFactory 和可选的 LoopFactory Computer。适配器为两个宿主管理的 Codex 预设登记文件交接能力。宿主负责账号、模型、工作区、执行控制和编程活动流。适配器不启动进程，不读写凭据。未安装 LoopFactory 时，适配器不执行任务。

本地软件包流水线注册配置表单时仅读取系统或内置来源。普通项目可以指定开发执行来源。用户、组织及项目的实际权限在开发协调助手的调用上下文中复核。助手从文件契约工具取得宿主解析的绑定，再使用 Project Tasks 派发。登记时再次核对来源、绑定和修订号。未选择云电脑时，自动模式只接受原有沙箱交接。预检不会把已发现的云电脑直接标为已授权。

交接目录由案例、操作和执行代次确定。CLI 在项目根目录下写入交付清单、决策文件和报告。决策文件仅包含操作 ID、结论和摘要。平台提供调用身份。三份文件均以宿主提交的固定版本为准，逐一核对租户、组织、用户、项目、调用、文件选择和摘要，再比对项目文件。随后沿用候选清单、源文件摘要、固定审查快照、独立验证和 ZIP 交付。缺少证据时保留原任务以供核查，禁止自动改用其他账号或重放不确定的调用。

首期支持普通个人云电脑的项目工作目录。共享群组和自定义预设未纳入此次适配。
