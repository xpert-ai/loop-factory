# Xpert Platform 改造审核清单

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-08 · 实施记录 0.11 · **用户已批准按顺序实施，并在现有本地数据库启动服务验收；P5-AUTH 0.1 与 P7-HISTORY 0.1 已明确批准；未来外部适配的变更独立评审，不是核心前置。**
> 对应[LoopFactory 总体计划](2026-12-07-loopfactory-plan.md)。

2026-12-09 用户批准 P9-DECLARATIVE 0.1 第 1–6 步并要求测试验收，已完成实现、自动化测试和真实 Assistant 控制链路验收，见[声明资源与 Assistant 工具的具体改动及实施顺序](2026-12-09-platform-pipeline-authoring.md)。随后用户批准第 7 步和总 Assistant 接入，已完成本地验收，见[补充记录](../acceptance/p9-step7-20261209.md)。本项独立于上述历史批准范围。

2026-12-10 用户批准[六步 Coding SOP 交付补充](2026-12-10-coding-sop-delivery.md)：通用交付能力与恢复、文件阶段接受前校验、具体收集诊断和原生投影检查，以及总 Assistant 真实新 SOP 验收。实现保持既有授权、Runner、历史决策与禁止重放边界。

该六步已实施并完成本地[真实全流程验收](../acceptance/p9-delivery-20261210.md)：独立实现与验证、10 个不可变 Artifact、正式阶段接受和 Pipeline 完成都已核对。首轮故障及修正、人工诊断、恢复测试范围与预览发布限制保留在记录中。

2026-12-10 随后获准修正路径提示并重做无人干预验收。补充原文件阶段上下文向子任务传递、已授权项目类型的工具结果、准确的读取/绑定/summary 接受说明及可配置任务工具可见性；未增加共享契约、数据表或调度器。LoopFactory 保留具体 Coding 指导，明确候选、阶段与 Invocation 三类文件位置。第七轮[无人干预验收](../acceptance/p9-paths-unattended-20261210.md)通过，前六轮失败保留；既有 SOP 文件化迁移仍非本次前提。

## 1. 审核规则

用户明确要求：涉及 Xpert Platform 的升级改造须慎重并由用户审核；LoopFactory 内部架构可自主设计，整体实施须等计划审核后开始。

仓库 `xpert/AGENTS.md` 同样要求：

> “before adding or modifying important platform functionality in Xpert, including middleware, entities and jobs, explain the necessity, proposed changes and impact, and obtain the user's review and explicit approval. Existing approval applies only to the agreed scope.”

因此按“先形成具体方案 → 审核明确范围 → 实现及验证 → 审阅补丁 → 单独发布”执行。不会先修改平台、再以已经完成为理由要求追认。

本版按用户新增原则收缩平台范围：NsJail 保持通用，Coding 业务优先以文件交接和 Agent 自主判断完成。新的 CodingCLI 执行方式优先通过 LoopFactory 内新增 Agent Runtime Provider 实现。原 P1 专用编程后端、宿主接线改造和 P2 NsJail 验收器均不再作为默认建设项。本文是必要性和影响分析，不是已经定稿的 API diff。进入每项实现前补充精确接口签名、受影响模块、迁移/部署步骤和测试计划；如果用户仅批准总体方向，仍不能把未明确的平台变更视为批准。

批准记录应包含：变更 ID、方案版本、批准范围、排除项、日期和对话/评审引用。子项扩大范围或引入新 SDK/数据库/权限变化时重新提交审核。LoopFactory 产品计划的批准只启动获准插件范围。

## 2. 审核总览

| ID | 变更 | 必要性 | 风险/影响 | 当前状态 |
| --- | --- | --- | --- | --- |
| P0 | Coding Project 从内置源码转为独立插件来源 | 三场景完整迁移需要；只读 Review 不需要 | 打包、加载、包身份与旧流程兼容 | 已批准本地实施，进行中 |
| P6 | ProjectTask 去除 Provider 名称特判 | 新 Runtime 与既有 Runtime 遵守相同任务约定 | 根据 purpose.type 检查项目技能，不新增注册表/权限/数据表 | 已批准本地实施，进行中 |
| P1 | Provider 接入暴露的通用执行/文件能力缺口 | 已确认开源 Strategy 缺少已授权沙箱入口 | 进程、文件、恢复、资源；禁止 Coding 语义 | 2026-12-07 明确批准，实施中；见[具体方案](p1-sandbox-runtime-review.md) |
| P1-ADMISSION 0.1 | 无启动句柄的已拒绝执行无法收敛 | 旧手工绑定缺少沙箱能力，Provider 尚未执行即失败 | 可选被动核实、固定目标与 Provider、租约/CAS 保护；不重放、不增加 HTTP/表 | 2026-12-08 明确批准并落地；见[具体方案](p1-admission-recovery-review.md) |
| P1-PROCESS-REJECTION 0.1 | 明确未启动与未知结果的取消收敛 | 旧 Runner 启动前拒绝，原账号仍被占用 | 结构化未启动证据、原 generation 内取消与禁止重放；不增加业务表或 Coding 逻辑 | 2026-12-08 明确批准并落地；原任务取消、任务图同步及原账号复用通过，见[具体方案](p1-process-rejection-review.md) |
| P2 | 文件验收与既有正式接受的最小桥接 | 可选；新文件型 SOP 不以此为前置 | 报告来源/候选引用与现有任务决策兼容 | 未批准/后置 |
| P3 | Pipeline 直接使用 managed Runtime 的授权接线 | 可选；首期绕开此需求 | caller 授权、项目角色、绑定修订与配额 | 未批准/后置 |
| P4 | 个人 Runner 与 Native 接入 | 可选；非首版依赖 | 设备身份、远程租约、网络、凭据与事件 | 未批准/后置 |
| P5 | 经实际验证缺失的公开插件契约 | 条件项，不能预先空泛批准 | SDK 兼容、View/领域调用边界 | 未批准/待具体化 |
| P5-AUTH | 私有文件与受管登录进程的通用接口缺口 | P1 仅有业务交接文件和 Invocation 进程作用域 | 通用 SDK/执行边界；账号实体、服务、存储与 Views 全归 LoopFactory | [具体接线 0.1](p5-auth-private-process-review.md)获明确批准并已实施；本地真实登录、跨任务、运行中重启和取消后复用已通过，完整边界见 M3A |
| P7-HISTORY | 原生流水线历史节点查询 | 真实换轮后旧节点仍在，但被 active 过滤条件遗漏 | 仅历史只读查询；不改变调度、schema 或权限 | [具体方案 0.1](p7-pipeline-history-review.md)已获明确批准并完成；10 项 PostgreSQL 定向测试、现有两轮数据及浏览器执行导航通过 |
| P8-EVENTS 0.1 | Pipeline 错误/结束事件回传原 Assistant 会话，同时通知发起用户 | 用户于 2026-12-09 明确要求平台通用回传，由 Assistant 自主处理与展示产物 | 发起上下文、可靠投递、会话续接、账号通知及通用结果工具；无 Coding 业务规则 | 2026-12-09 已审核通过并实施；功能说明归入 Xpert 仓库的 `docs/zh-Hans/guides/project-pipelines/events-and-delivery.mdx` 及英文对应页，[本地验收与未验证层](../acceptance/p8-events-20261209.md)独立保留 |
| P9-DECLARATIVE 0.1 | 平台提供声明式 Pipeline 模板及 workarea 发布、配置工具，供 LoopFactory 等领域 Assistant 使用 | 现有 Project App 的类型/顺序限制及缺少通用 workarea 发布工具阻碍灵活组合 | 新资源 schema/组件、目录/校验、固定版本解析、发布回执表与 middleware/UI；保留现有执行与权限 | 2026-12-09 已获批并实现第 1–7 步及总 Assistant 接入；[方案](2026-12-09-platform-pipeline-authoring.md)、[验收记录](../acceptance/p9-declarative-20261209.md)。[第 7 步接入验收](../acceptance/p9-step7-20261209.md)已完成；通用能力归平台，Coding 指导与适配器归 LoopFactory |

以下内容不需要因此修改平台：通过现有 `IAgentRuntimeStrategy` 注册新的 CodingCLI Provider、插件内 CLI 协议/transport 适配、SOP 目录与模板、Coding 业务 schema、现有公开 adapter 的实现、三场景内部重构、CodingAgentAccount 插件实体/存储/账号服务与管理 Views、其他领域 Views、仓库 CI 和文档。若实施证明现有接口无法支持，停止依赖该接口的工作并提交具体 P5，不绕开宿主边界。

P5-AUTH 的通用私有文件和独立受管进程接线已落地，见[实施与验收记录](../implementation/m3a-runtime-accounts.md)。用户已明确账号在 LoopFactory 内存储，并增加 Views；coding-runtimes 自行维护账号数据、登录/刷新/退出与 UI，平台不新增 RuntimeAccount。原多实体授权/租约方案不再推进。详见[账号归属与复用](coding-agent-auth-architecture.md)。本项不包含 P2/P3/P4，也不授权自动读取或复制桌面账号。

### 未来外部适配的条件项

核心按[通用扩展契约](runtime-auth-extension-design.md)设计，不以商业版或远程电脑存在为前提，不因预留扩展新增平台实体或环境枚举。具体外部适配独立安装和验收，接口不足时才提出精确补丁。

P5-COMPUTER 仅保留为[Pro 外部适配示例](pro-docker-cloud-computer-compatibility.md)中的条件项：核对既有 CLI 目录/状态/管理入口的公共路径，确有缺口才提交 Pro 所属域的最小桥接，保留原权限和认证所有权。该示例还须独立核对 P1/SDK 差异、Docker 被动重连及文件交接；这些不是 LoopFactory 核心待办或启动条件。当前均未实施或批准。

### 2026-12-07 额外运行发现

- API 执行中重启的 SandboxFind 空缓存缺口已按用户批准的 [P1 重连补充](p1-sandbox-reconnect-review.md)修复：可选 Provider findExisting 只读连接原环境，不回退 create。94 项定向测试通过；真实 API 重启后直接观察同一原进程、原生任务取消与幂等取消、任务详情/任务图/关联执行终态同步均通过。业务任务保持待处理，旧 CRUD 持久字段语义未改。
- 真实终端流式接口在 response close 时触发通用 `takeUntilClose` 的未捕获 TypeError，导致 API 进程退出；当前已恢复 API，并使用既有 managed service 完成测试复验。需先形成独立 HTTP/SSE 最小复现，确认 Nest/RxJS 适配及资源清理根因，再提出最小修复和受影响流式接口回归范围；本次未修改该公共算子或终端接口。
- Runtime 部署修订变化后，协调助手复用历史 bindingId 会被正确拒绝，但 `project_dispatch_task` 的该选择错误终止了协调回合。重新读取实时目录可恢复，未放宽绑定校验。改进可恢复工具错误的观察格式应单独核对是否有已提交平台工作，避免在插件加入硬编码重试逻辑。

## 3. P0：Coding Project 独立仓库与加载切换

### 2026-12-07 批准记录

用户在平台改造讨论后明确：“我审核通过，请开始按顺序落地实施（在本地现有db上启动服务来测试验收）”。实施范围包括三插件提取、P0 的本地外部插件加载切换、P6 任务通用性调整，以及插件侧 SOP/Runtime 开发和本地验收。现有数据库保留，不重建业务数据。远程发布、npm publisher 切换和生产部署不在此次范围内。P1/P5 新公开契约须先给出已验证缺口和具体接口，P2/P3/P4 保持后置。

本地加载使用原包身份的 LoopFactory 制品，移除开源版默认内置注册，采用已有安装记录加载机制。旧内置源码先保留作迁移参考，不继续默认打包；正式删除与 Pro 发版同步需在兼容验收后收尾。

### 事实与需求

`@xpert-ai/plugin-coding-project` 位于两个平台仓库的 `packages/plugins/coding-project`，当前 private，依赖含 `workspace:^`，平台 `.deploy/api/build.mjs` 和 `.deploy/api/package.json` 纳入其构建。直接将目录搬走会影响镜像产物，直接安装同名外部包又可能重复注册项目类型、模板与服务。

### 拟议方案

先在 LoopFactory 等价提取源码和历史、验证独立 tarball，保留包名/namespace/表名/模板引用。平台旧副本暂不移除，新包先在不重复加载的隔离测试环境验收。

通过后建议由 LoopFactory 成为唯一源代码和发布源；平台若继续默认提供 Coding Project，则依赖固定版本的外部制品，使用现有插件加载机制。是否继续预装、是否改为显式安装，是本项需批准的产品/部署选择；不得为了搬仓库自行修改插件加载优先级。

### 影响与禁止扩大项

- 影响：开源/Pro 镜像构建清单、包来源、内置/外部互斥、版本声明、助手更新说明。
- 保留：历史项目类型、Assistant IDs、模板定义、Operation、证据和授权。
- 不包含：删除业务表、重建项目/助手、自动迁移活动 Round、把 Pro Computer 开源化。
- 发布权切换和许可证确认是独立前置，不能把 `private: false` 当作已经获准公开发布。

### 验证、回滚与批准点

验收：空库安装、旧项目读取、在途旧模板恢复、新 SOP 创建、同名包单实例注册、开源与 Pro 两种镜像、旧助手原位升级保留绑定。用真实打包产物验证，不靠 source alias。

回滚：保留上一个宿主镜像/包来源，暂停新建实例；确认新写入数据兼容旧包后才能回退。不得在 rollback 中同时激活内置与外部副本。

批准时明确：平台是否继续预装；采用哪个固定制品版本；两仓库同步范围；旧源冻结与唯一发布源切换时点。

## 4. P1：通用执行与文件能力缺口（已批准）

2026-12-07：在确认开源 InvocationFactory 不能向 Strategy 提供已授权沙箱后，提交了[具体接口及影响方案](p1-sandbox-runtime-review.md)。用户明确回复“批准 P1，继续实施”。批准范围为 sandbox deployment、按 Invocation 授权的进程/文件 capability 及现有沙箱接线；P2/P3/P4 不包含在内。

### 事实与重新划界

开源版已有 NsJail interactive sandbox；SDK 有 AgentExecutionRunner 契约，具体 Factory、direct process/SDK transport 的实际接线仍需验证。但接口暂未接通，不直接推出“必须让 NsJail 理解 Coding Invocation”的结论。

优先在 LoopFactory 的 coding-runtimes 插件中新增 Agent Runtime Provider，使用现有 `IAgentRuntimeStrategy`、注册发现和获准的公开执行接口。CLI 参数、协议解析、私有 HOME、会话恢复和认证配置适配留在插件侧；不预设增加宿主专用执行器或改造 Factory 装配。LoopFactory 通过文件传递任务和结果。NsJail 只认识获准进程、受限路径、句柄、资源和退出状态。

### 提交本项前的证据

先在获准实施范围内用新 Provider 完成最小接入并核对能力清单：命令/后台进程、日志、稳定句柄、停止后代、受限文件传输、隔离目录、超时和恢复。若现有能力可满足，记录“无需平台改造”，不为架构对称新增 Factory、registry 或 RPC。

若缺口只是 CLI 协议、配置或已有公开接口的调用方式，在新 Provider 内完成，不算平台改造。既有 agent-runtimes 不需要因本方案整仓迁移或被覆盖；确需修改其公开组件时另列插件变更范围。只有公开授权/执行/文件接口无法表达所需操作时，才提交具体最小平台变更；不能以新增 Provider 为理由增加宿主白名单或通用注册表。

### 允许提出的最小通用改造

- 通用启动/观察/停止接口、可恢复进程句柄、日志/事件有界读取。
- 通用受限文件读取/写入/导出、只读输入和不同可写工作目录；业务路径含义由调用方决定。
- 资源、网络、后代进程退出和 TTL 清理。不会自动把 compute 短任务改为无限时长。
- 宿主侧把通用句柄映射到已有 Invocation/checkpoint；NsJail 不持有 Pipeline Round 或验收状态机。

明确排除：`reviewCandidate`、`acceptTask`、`submitPR`、Git/CI provider、需求/测试规则、业务报告 parser、SOP 重试次数、发布策略。NsJail 不按 `result.json` 或退出码判断“代码通过验收”。通用文件摘要只能证明字节身份，不能证明业务正确。

### 影响、验证、回滚与批准点

每项候选变更提交失败的 Provider 调用路径、现有公开类型/方法、可复现结果或明确的静态契约缺口、为何不能在插件内解决、最小方法/类型与兼容方案；不能以尚未做完验证为理由整体升级 Runner。

通用能力测试包括普通长进程/文件工作负载、日志上限、停止子进程、断连重连、目录越界、资源耗尽与文件复制一致性；另由 LoopFactory 做真实 CLI/文件交接端到端验证。这样可以分别证明隔离与业务行为，避免 sandbox 测试依赖某个 Coding 模型或 SOP。

回滚先停止新派发并观察已有执行；已有句柄与文件版本保留可核查。若升级 Runner 协议，规定 health/版本兼容窗口。没得到所需能力前，相关执行模板保持不可用，不降级成宿主 Bash。

批准范围和部署影响以 [P1 具体方案](p1-sandbox-runtime-review.md) 为准。首期配对源码验收不等于已发布 SDK 兼容；新 Provider 保持私有预览，待正式 SDK 发布再声明公开兼容范围。

## 5. P2：文件验收与既有正式接受的桥接（可选）

### 取代上一版的预设

撤回“先实现 NsJail ProjectReviewEnvironment/verifier 才能开展 Coding 验收”的默认方案。新的业务验收由独立 Agent/CodingAgentCLI 读取任务与固定候选，自主运行必要测试、分析证据并产出验收报告；LoopFactory 负责收集和归档。NsJail 完全不解释报告。

开源 `DefaultProjectReviewEnvironment` 的限制仍是源码事实。文件报告本身不能解除这个限制，也不代表已经产生平台 formal acceptance。

### 默认插件路径

LoopFactory 新文件型 SOP 使用显式的“Agent 验收结论”及文件证据；按已声明的 decision 映射推进相应模板。身份、候选版本、报告来源和必要文件的技术校验属于插件提交边界，业务是否满足需求由 Agent 判断。

现有 Coding Project 模板如果要求正式 ProjectTask 接受，继续遵守旧契约。在文件型 SOP 与旧模板之间使用明确结果类型和新版本，不能伪造 reviewer、关闭旧 verifier 或降低旧模板门禁。

### 何时需要本项

仅当具体 SOP 确实要把外部/文件型验收接入平台现有正式接受，且公开 API 无法表达真实来源与候选关系时，提交最小桥接方案。优先复用现有能力，不先添加新的 Review 系统或修改 NsJail。

批准前必须说明：真实消费者、当前接口限制、是否需要显式的评审证据类型、来源身份、候选精确引用、现有独立性约束如何保持、接受/撤销语义及旧调用者兼容。新增通用挂载/文件复制能力如有必要归入 P1，不混入业务验收。

### 校验范围与边界

桥接只验证可机械确定的授权、执行身份、候选版本、文件完整性、正式决策状态；不重新推理报告中的业务结论，不内置测试充分性评分器，不规定 CodingAgentCLI 必须按固定命令序列执行。

验收关注：旧 SHA 报告、改写后的候选、错误生产者、同一执行冒充独立验收、文件传输成功误标平台接受、旧正式决策撤销、重试同一报告的幂等性。业务验收效果在 LoopFactory 的实际案例中验证。

未批准或无可用桥接时，新 SOP 可记录真实的 Agent 验收/交付结果；凡后续动作要求平台 formal acceptance，仍明确阻塞该动作。不得把“Agent pass”显示为“平台正式接受”。

回滚停用新桥接而保留报告、来源与旧决策历史，不重写已经记录的状态。当前本项后置，并非所有 Coding SOP 的基础依赖。

## 6. P3：Pipeline 直接 managed Runtime 绑定（后置）

现有 PipelineRuntimeBridge 支持 runtime_binding，但 managed runtime 的作用域/角色解析拒绝 project_pipeline。首期用 Assistant → ProjectTask 路径即可，无需提前改授权。

若后续确需“流水线节点直接绑定 CLI”：设计由已授权 project/pipeline/role/binding revision 解析 actor、模型访问和环境；保留 delegation 与预算审计；不得伪造 conversationId 或冒用 project_agent 来通过现有检查。

影响：managed-runtime、resolve-managed-runtime-actor、候选发现与授权；可能涉及配额与模型访问来源。验收跨项目/组织、绑定撤销、版本变化、缺 conversation、恢复旧 binding、最小调用主体。回滚隐藏新候选且保留在途观察。

批准点：具体 SOP 消费者及收益、授权规则、兼容调用路径、接口 diff。没有真实消费者时不实施。

## 7. P4：个人 Runner 与 Native（后置）

借鉴 LoopForge 的 outbound 领取、task lease、heartbeat、控制和事件回传。Runner 客户端可以放 LoopFactory 独立工具包；平台侧设备身份、环境绑定、授权、派发和持久化接入必须审核。

需先选择：远程 runtime binding 还是已有 Runner 契约的远程 transport，不能同时建设两套注册表。使用短期设备授权、可撤销凭据、幂等 task/invocation、序号去重与 bounded logs；个人设备不上传其全部账号配置。离线不等于失败，取消送达不等于退出。

Native capability 显式声明 OS、文件/网络/进程隔离和信任级别，按任务要求匹配。macOS/Linux 各自验收；不能用 cwd/private HOME 替代 OS 隔离。远程代码与凭据的保留/清理需要用户可见控制。

验收：设备克隆/撤销、过期租约、重放事件、重复派发、断网重连、个人 CLI 认证过期、取消后子进程、错误 workspace、越权 artifact 上传。回滚撤销设备和停止新派发，已执行未知操作保留待核查状态。

批准点：设备信任模型、协议、注册与绑定所有权、代码/凭据边界、两平台运行限制、验收清单。

## 8. P5：公开契约缺口（只按具体事项提交）

候选需求包括：现有 Files/Artifacts 无法满足的受限文件交接；只有文件引用不能满足真实消费者时才考虑跨场景 ReviewReport 的公开操作；可选插件目录发现；Coding 执行能力的明确类型；原生 Pipeline View 的精确导航/嵌入；前端 SOP 必需但缺失的 preview/browser 路径。

这些只是调查方向，不是需要新增 API 的结论。每项必须先证明现有 Project Pipeline adapters、ProjectTasks、Files/Artifacts、Runtime Strategy、View/clientCommands 或既有插件服务契约无法满足。

提交模板：

| 字段 | 必填内容 |
| --- | --- |
| 消费者 | 包、SOP、具体操作；至少一个真实调用路径 |
| 缺口 | 当前接口与失败证据，不能只说“架构更优雅” |
| 替代 | 不改平台方案及为何不足 |
| 最小变更 | 精确类型/方法、输入输出、作用域、错误与恢复语义 |
| 影响 | SDK、平台模块、旧插件、权限、部署、数据 |
| 验证/回滚 | 针对性测试、兼容窗口、停用路径 |
| 审核 | 用户批准的版本/范围，未批准部分 |

不暴露宿主内部 service/factory，只为明确外部插件需求提供最小接口；不要为内部 DI 解耦注册新的 SDK capability，不以 CQRS 类身份跨包调用平台。

## 9. 实施审核与发布审核分开

每项平台变更批准后，在对应平台仓库的独立 worktree/feature branch 实现；LoopFactory 插件代码则直接在 `loop-factory/` 编写，无需额外 worktree。PR 描述应有触发问题、前后行为、最小 diff、实测证据、未验证层和回滚影响。平台与 LoopFactory PR 分离，不把平台修改埋在插件提取提交中。

合并、创建远端仓库、切换 npm publisher、许可证变更和生产数据迁移仍按具体授权执行。用户已批准本地插件安装、服务启动、现有数据库验收和列明的平台改造；当前已在指定 LoopFactory 仓库及 Xpert worktree 实施，并部署到本地验收环境。M4 新文件型流水线仅修改 LoopFactory，没有扩大平台补丁范围；远程发布与生产部署尚未执行。
