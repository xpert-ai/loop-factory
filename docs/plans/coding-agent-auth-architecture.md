# Coding Agent 账号复用方案

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-08 · 方案 0.6 · 账号存储、服务、Views、扩展贡献及 P5 接线已实现；真实 Codex 登录、跨任务、运行中重启和取消后复用通过本地验收。范围与保留项见[实施记录](../implementation/m3a-runtime-accounts.md)。
> 需求：**有了账号后，能使用该 Coding Agent 的程序都能使用该账号。**
> 账号实体、服务和 Views 均属于 `coding-runtimes` 插件；平台剩余通用接口缺口见 [P5-AUTH](p5-agent-auth-review.md)。本版采用[通用扩展边界](runtime-auth-extension-design.md)，核心不假设外部环境或认证系统存在。

## 1. 产品行为

账号配置一次，所有使用对应 Coding Agent 的程序自动复用：Software Delivery、Coding Project、Code Review、项目流水线以及后续接入的程序，使用同一账号入口。用户不需要给每个项目、Assistant、SOP 或任务再次授权，也不需要操作凭据租约。

账号范围沿用平台已有的用户或组织归属。“所有程序”指该账号归属范围内的程序，不改变既有租户隔离和程序本身的执行权限。后台任务沿用已持久化的执行归属，不因查看任务的人变化而切换账号。

2026-12-08 已批准并扩展为多个独立账号，每种 Coding Agent 在现有归属范围内选择一个默认账号；切换只影响新执行，原任务保留原账号。详见[多账号实现](../implementation/multiple-coding-accounts.md)。未来可由独立扩展提供其他执行位置和认证来源；核心只按扩展声明的兼容组合与非秘密引用接入，不定义环境产品枚举。已有 Runtime Provider 身份保持不变，通过可信配置和插件声明的 Agent 类型解析，不靠名称猜测或模型选择账号。

界面提供：新增并命名账号、选择账号查看状态、登录/配置、修改名称、设为默认、重新登录及退出登录。任务取消不会退出账号；退出账号后所有新调用都停止使用它。

## 2. 最小数据模型与选型

在 `packages/coding-runtimes` 内维护独立的 `CodingAgentAccount` 账号记录和带修订号的 `CodingAccountDefault` 默认选择，配套 `CodingAgentAccountService`。实体、迁移、账号操作和管理 Views 都由 LoopFactory 发布维护，平台核心不新增 `RuntimeAccount`。不再创建独立的使用授权、登录会话或执行凭据租约实体。

| 内容 | 用途 |
| --- | --- |
| 账号 ID、既有用户/组织归属 | 确定账号属于哪个现有范围，不包含项目或 Assistant 绑定 |
| Coding Agent 类型、认证方式 | 例如 Codex 账号登录、Claude Code 账号登录或显式 API Key |
| 脱敏账号信息、状态 | 显示当前实际使用的身份，以及未登录、登录中、可用、需重新登录 |
| 受保护的认证材料或存储引用 | 跨任务保存登录态；只保留一个权威来源 |
| 内部更新版本与必要恢复信息 | 防止旧登录结果覆盖新账号，协调刷新和服务重启；不作为用户管理对象 |

使用现有 `@XpertServerPlugin` 的实体注册机制，可存入当前 Xpert 使用的数据库；同库不改变插件对实体的所有权。保持已有 `system` 级别和 `loopfactory_runtimes` namespace，拟用 `pluginArtifactTableName(namespace, 'coding_agent_account')` 生成插件表名。安装与升级走既有插件 schema 流程，不修改平台核心实体列表。

LoopFactory 自有认证材料由插件在服务端加密持久化或引用获准的受保护存储。密钥由运行环境受保护配置提供，与账号密文分开；具体加密/密钥接口在实现时核对可用公开能力，不依赖平台私有 ConnectorService。前端字段遮挡不等于存储加密；账号与密钥不写入源码、制品、浏览器存储或通用插件配置导出。

继续采用单一账号记录，原因是它直接表达“某种 Coding Agent 的可复用账号”。Integration、Connector 保留现有作用，不要求每个账号同时创建三类记录，也不为本需求扩展 Connector 的授权体系。加密、身份上下文和已有账号界面组件按实际需要复用；不预先抽取通用认证中心。

外部来源的已有认证不迁入 CodingAgentAccount。运行配置只保留来源 ID、契约版本及适配器认可的不透明非秘密引用，View 按声明呈现状态与管理入口；核心不要求机器 ID、工具 ID 或某种连接模式。存储、刷新和退出由来源负责，不新增外部来源表，不复制 token，也不对两边做双向同步。

取消上一版的 `RuntimeAccountGrant`、`RuntimeAuthSession`、`RuntimeCredentialLease` 三个新实体及其管理接口。登录的过程状态保存在账号记录或已有临时状态设施中；执行恢复沿用 Invocation/进程句柄。内部锁是实现细节，不建立新的业务租约系统。外部系统已有执行授权和内部可靠性机制由其适配器沿用，本方案不另建，也不绕过它们。

## 3. 调用关系与职责

```mermaid
flowchart LR
  User[用户] --> View[LoopFactory 账号管理 View]
  View --> Source[已安装来源的状态与管理适配]
  Apps[交付 / 项目 / Review / 其他程序] --> Runtime[平台现有 Runtime Provider]
  Runtime --> Source
  Source --> Service[内置：CodingAgentAccountService]
  Service --> Account[插件账号存储]
  Source --> External[可选扩展：原认证系统]
  Runtime --> CLI[所选环境的 Coding Agent]
```

账号按 Coding Agent 类型与可信执行归属自动解析，业务程序不用传 grantId、leaseId 或指定其他用户的账号。具体调用方须接入相应 Runtime，由该 Runtime 与认证来源适配完成实际使用。配置一份账号不会使任意外部进程或远程机器凭空获得认证。

- **LoopFactory 账号模块**：账号实体与持久化、按可信归属解析默认账号、登录/刷新/退出、管理 Views；仅位于 `coding-runtimes`，不另拆公共账号插件。
- **Xpert Platform**：通用核心提供既有用户/组织上下文、插件实体和 View 宿主、Runtime/Invocation 与执行能力，不新增 Coding 账号模型，不因外部产品适配扩大核心领域。
- **LoopFactory Runtime Provider**：适配官方 CLI 登录、账号检测、缓存格式和运行启动；各场景复用同一路径。
- **执行环境**：通用进程、隔离与私有存储能力，不解析 Codex/Claude 账号或 Coding 业务。
- **外部适配扩展**：独立提供运行和认证来源接入、文件映射及管理入口；核心不导入其产品实现。
- **业务 Agent**：继续通过任务与报告文件完成实现、审查和交付，不管理登录流程。

业务场景不读取账号表、不各自复制登录逻辑，直接消费者是 Runtime Provider。当前与计划的复用范围如下。旧场景保留的产品名称是迁移事实，不是核心扩展契约的类型清单：

| 消费者 | 当前状态与目标 |
| --- | --- |
| Coding Project 文件交付 | 已使用 `loopfactory-codex`；账号复用接线后直接受益 |
| Software Delivery | 旧 `codex-computer` 路径继续复用 Computer 现有认证；新增普通沙箱路径使用插件账号，不自动改写旧执行 |
| Code Review | 当前原生 Assistant 使用模型配置；后续 CLI 审查才消费 Coding Agent 账号 |
| 新 SOP 或其他插件 | 经所选 Runtime 与来源适配间接复用账号，不必访问账号表 |
| Pipeline、Invocation、NsJail | 调度或执行基础，不直接消费 Coding 账号 |

### 3.1 插件目录与管理 Views

```text
packages/coding-runtimes/src/
  accounts/
    entity.ts             # CodingAgentAccount
    service.ts            # 账号操作、解析与持久化
    cli-auth.ts           # CLI 认证适配，按实际需要拆分
    view.ts               # 账号 View 的查询与操作
  remote-components/accounts/src/
    main.tsx              # 账号管理界面
```

以上是拟议目录，不表示代码已创建。实体、服务及 View Provider 在现有 Runtime 插件模块注册；补齐其直接依赖、构建资产和元数据，不从其他 checkout 引入源码。

首期一个“Coding Agent 账号”管理 View，包含账号列表和所选账号的登录/详情面板。由 `coding-runtimes` 提供，LoopFactory 统一入口通过现有 View 导航打开；不因从某个项目进入就创建该项目的账号副本。只在已有 View/导航契约无法实现时记录具体缺口，不预设新平台页面或路由。详细操作、展示和验收见[账号管理 Views](../product-design/features/coding-agent-accounts.md)。

## 4. 登录、执行与退出

### 登录一次

用户在 LoopFactory 账号管理 View 发起登录，后台启动对应官方 CLI 的登录过程，显示所需授权步骤。收到真实成功结果并保存认证材料后才显示“可用”。登录过程不占用编码任务的超时；未登录的程序返回账号设置入口，不为每次任务各发一组设备码。

登录进度只需绑定当前账号操作和受管进程，使用内部 attempt 标识防重复与晚到结果。复用现有受管进程基础，登录不加载业务项目；现有公开路径不能支持时，按 P5-AUTH 补充最小接线，不伪造 ProjectTask 或直接在 API 宿主启动任意命令。

### 程序自动复用

以下步骤用于 LoopFactory 自有账号；外部来源自行实现其认证使用路径，不要求进入此认证文件投递流程。

1. 程序按已有权限启动对应 Runtime；插件账号服务从受信执行上下文找到该范围的默认 Coding Agent 账号。
2. Provider 将必要认证文件提供给目标执行环境，任务 HOME、源码和会话继续独立。
3. CLI 执行业务，官方 CLI 负责其支持的认证刷新；刷新后的材料保存回原账号。
4. 成功、失败或取消只清理本次执行的临时状态，保留账号供下一次使用。

账号引用和非秘密状态可以记录在原 Invocation 中，认证原文不得进入任务书、结果文件、Project Files、Artifact、普通日志或模型上下文。正常刷新不改变 Runtime deploymentRevision。

### 必要的内部可靠性

- 同一认证缓存可能发生刷新冲突时，在统一账号适配内部协调。首期缓存模式按账号串行使用，借用既有调度/等待能力；不同账号与不使用该 CLI 的任务不受影响。
- 保留持久账号副本，更新以版本校验和原子保存完成。失败或取消也要保存已经发生的有效刷新。
- API 重启后读取原账号与原进程状态，不重新登录、不重复启动业务。旧进程是否停止不明时保留恢复状态，不仅凭内存锁丢失就允许第二个刷新者。
- 网络超时、余额不足、限流分别反馈；只有确实需要登录时才提示重新登录。

这些是实现可靠性要求，不增加项目授权、租约产品或独立调度器。

### 退出或更换账号

对 LoopFactory 自有账号，退出使账号立即停止被新调用使用，并使旧登录回调失效。通过现有 Invocation 取消路径处理正在使用它的任务，确认相关进程停止后清理认证副本；未确认的停止状态如实展示。更换账号先完成旧执行的处理，后续程序统一使用新账号。

退出不是一次普通任务取消。新账号也不注入仍在运行的旧任务，以免同次执行混用身份。外部来源的退出与在途影响由其管理入口说明并执行，核心不强套内置账号的生命周期；移除来源选择不等于退出原系统账号。

## 5. 执行环境与文件边界

首期只落实当前 NsJail 路径：账号认证材料持久保存，必要文件经受控私有通道进入执行环境；业务文件仍走 Project Files。任务目录清理与账号持久化分开，不把整个 HOME 改成跨任务共享目录。

P1 已批准接口目前只覆盖 Invocation 交接目录，不能直接用它存放长期认证。所需最小私有文件/存储接线列入 P5-AUTH；不开放任意宿主路径，不增加 NsJail 的 Coding 逻辑。

未来环境通过独立扩展接入，核心只消费执行、认证就绪、文件交接和管理入口的通用声明；环境和认证来源分开表达，只有经验证的组合可选。扩展不存在时不影响默认路径；切换只影响后续执行。具体边界与“新增来源无需修改核心”的验收见[扩展设计](runtime-auth-extension-design.md)。外部适配自行核对所属宿主的接口与权限，不读取、上传或覆盖用户未授权的已有认证。

能使用账号不代表获得代码推送、发布或部署权限；这些继续遵守原功能的权限与人工关口。私有文件能避开业务产物，但不能保证同 UID 的任务进程无法读取已交给 CLI 的凭据，不能将该模式标成秘密完全不可见。

## 6. 已核实依据

| 已知事实 | 对简化方案的影响 |
| --- | --- |
| 改造前的 launcher 每次创建临时 HOME 并无条件设备登录 | 重复授权的直接根因；[当前脚本](../../packages/coding-runtimes/src/config.ts)已拆分独立登录与持久账号投递 |
| 现有 Connector 绑定工作空间/项目，个人账号及 shared-only Runtime 接口有自己的约束 | 不为本需求扩大其账号授权范围；复用适用基础即可 |
| Integration 已有组织集成及部分 QR 登录流程 | 可参考已有交互和轮询，不必把执行账号塞入集成配置 |
| P1 文件接口只覆盖业务交接空间 | 私有认证接线仍是具体平台缺口，不能靠换目录假装已经解决 |
| 当前已验证 CLI 版本是 Codex 0.174.0 | 登录、刷新与缓存读写在固定版本验证，不根据最新文档推定当前能力 |

平台源码依据相对 Xpert worktree：`packages/server-ai/src/connector/`、`packages/server/src/integration/`、`packages/server-ai/src/agent-invocation/` 与 SDK `agent/runtime/sandbox-process.ts`。源码事实不代表新增账号复用已通过运行验收。

协议验证参考：[Codex 认证](https://developers.openai.com/codex/auth)、[受信自动化认证](https://learn.chatgpt.com/docs/auth/ci-cd-auth)、[Claude Code 认证](https://code.claude.com/docs/en/authentication)。各 CLI 单独验证其缓存、刷新和使用条件；首期不实现外部 token 代理或自定义 OAuth 刷新协议。

LoopForge 仅借鉴“持久账号来源与执行副本分开、保留刷新结果”的实现思路，不移植完整租约体系或其私有认证接口。

## 7. 实施与验收

当前设计即区分执行和认证来源，并用合成外部插件验证最小扩展契约。先完成插件账号实体、服务和管理 View，再接通 OSS Codex 账号复用并恢复 M4。具体外部产品以后独立适配和验收，不作为核心后续阶段的前置条件。插件内工作可先用合成材料验证；真实执行所需的通用接口缺口按 [P5-AUTH](p5-agent-auth-review.md)提交精确差异审核。账号表本身走插件 schema，不列为平台核心数据库改造。Claude 与其他环境后续按相同简单约定接入。

| 验收 | 预期 |
| --- | --- |
| 管理 View | 登录/状态/更换/退出、重复点击、刷新返回、操作失败和权限边界通过；不向模型暴露认证材料 |
| 插件持久化 | 账号表由插件注册，重启/升级保留记录，密文与密钥分离；平台无 Coding 账号实体 |
| 一次登录、多程序使用 | 项目任务与另一个使用 Codex 的场景自动使用同一账号，无额外项目授权或设备登录 |
| API 重启后使用 | 账号仍可用，原执行可观察，不重新登录或派发 |
| 取消后再次使用 | 任务取消，账号保留，后续程序正常使用 |
| 刷新与竞争 | 更新持久化，两个程序不覆盖彼此新凭据；失败恢复不盲目重试旧认证 |
| 退出/更换账号 | 后续调用停止使用旧账号，旧回调不恢复它，执行中的处理可观察 |
| 账号范围与产物 | 沿用现有归属与执行权限，不跨租户串号；业务文件和日志不出现认证材料 |
| 扩展隔离 | 无外部扩展时完整安装和使用默认路径；新增合成来源不改核心类型/页面分支，不复制外部凭据 |
| 选择切换与扩展缺失 | 新任务使用新选择，在途固定原 Provider/适配器/来源/实例；缺失扩展保留引用和回执，不自动重放 |
| 旧功能 | 原 Connector、Integration、API Key、旧场景绑定和在途 Invocation 保持兼容 |

P5 接线后，业务 launcher 不再执行设备登录。首次使用新的插件账号存储需在账号 View 登录；不自动扫描旧临时目录或复制桌面登录。切换前已核实旧任务/进程状态；真实复用结果以实施记录为准。回滚保留已更新的认证材料，不恢复过期缓存或重放编码任务。
