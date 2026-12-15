# LoopFactory 全面计划与 Coding SOP 蓝图

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-09 文档审核：本页保留原计划与当时状态，不作为当前未完成清单。已实现行为见[中文功能文档](../features/zh-CN/index.md) / [English](../features/en/index.md)，未实现与待验收事项见[12 月 9 日清单](2026-12-09-remaining-work.md)。

> **2026-12-08 执行口径更新：** 本文保留阶段设计历史；其中“三个独立发布插件”、旧数据兼容/迁移、独立包版本及“尚未推送”等内容已被后续决定取代。当前为一个公共 LoopFactory 插件、三个内部 SOP 模块、pnpm 工程、全新功能且不兼容旧数据；源码已推送。后续工作和当前验收边界以[剩余工作盘点](2026-12-08-remaining-work.md)为准，历史运行结果继续见实施记录。

> 文档版本：0.10 · 2026-12-07（Asia/Shanghai）
> 状态：**已批准按阶段实施；P0/P6 及 P1 通用沙箱接线获准，现有数据库验收进行中**
> 产品名：LoopFactory；仓库目录：`loop-factory/`
> 技术基础：Xpert Project Pipeline；参考产品：LoopForge；仓库组织参考：xpert-data。

建议阅读顺序：先看第 1–5 节确认产品与仓库边界，再看第 8 节 SOP、第 10 节执行路线、第 15–16 节实施与审核；平台风险集中在独立的[审核清单](platform-change-review.md)，源码依据集中在[基线记录](source-baseline.md)。

本次修订：按[执行与认证扩展边界](runtime-auth-extension-design.md)移除核心对具体外部环境的假设。[账号方案 0.6](coding-agent-auth-architecture.md)保留 LoopFactory 自有存储与 Views，其他执行位置/认证来源由独立插件贡献；[Pro 接入](pro-docker-cloud-computer-compatibility.md)降为未来外部适配示例，不进入核心类型和必经实施阶段。[P5-AUTH 0.6](p5-agent-auth-review.md)仍只记录通用接口缺口。

## 1. 决策摘要

LoopFactory 定位为运行在 Xpert 上的 Coding 领域插件产品：把“需求 → 计划 → 实现 → 审查 → 验收 → 交付”沉淀成版本化 SOP，由编程 Agent 执行，由平台调度、授权和留痕，由人控制重要交付边界。

建议采用 **独立 monorepo + 三个现有场景插件 + 一个轻量统一入口 + 按实际复用提取的内部模块**。统一品牌不等于立即合并数据库、改包名或改项目类型。优先让 Code Review 在开源 Xpert 上形成可验证闭环，再以通用执行能力承载文件交接与 Agent 自主验收，最后扩展多 SOP 和个人 Runner。

七个关键决定：

1. **Project Pipeline 是唯一业务流程执行引擎。** LoopFactory 贡献领域实体、SOP 定义、角色、策略、适配器和界面，不维护另一份节点状态机。
2. **SOP 模板版本、Agent 角色配置、执行环境分开。** 一个“缺陷修复”流程可以绑定不同的获准 Codex/Claude 执行器，不因换执行器复制整套流程。
3. **三个既有插件先迁移、再逐步提取共性。** 保留 npm 名称、命名空间、历史流程及证据格式，避免迁移与产品重构相互掩盖问题。
4. **开源默认路线为原生 Assistant + NsJail。** 核心不假设其他环境存在，通过通用契约支持未来独立适配。旧场景绑定继续保留；个人 Runner 是后续可选交付。
5. **NsJail 保持领域无关，Coding 优先文件交接。** Agent/CodingAgentCLI 读取任务和候选文件，自主决定实现、检查、修复、验收与交付步骤；LoopFactory 收集其报告和产物，平台只守住授权、执行身份、版本和持久化边界。NsJail 不理解 PR、测试是否充分、业务通过或发布策略。详见[文件交接与 Agent 自主执行](file-handoff-and-agent-autonomy.md)。
6. **CodingCLI 优先通过新增 Agent Runtime Provider 接入。** 在 LoopFactory 插件侧实现现有 `IAgentRuntimeStrategy`，复用平台发现、绑定、Invocation 与 Sandbox 能力；CLI 协议与环境 transport 分开，不预设新增宿主执行器或改造 NsJail。只有真实接入暴露公共接口缺口时才提平台变更。
7. **所有平台改造独立审核。** 计划通过不代表批准平台代码、SDK、授权模型、数据库或部署配置的修改。详见[平台审核清单](platform-change-review.md)。

## 2. 本轮范围与明确边界

规划阶段已完成仓库更新、worktrees、源码分析和审核清单。用户随后批准按顺序实施，并要求在现有本地数据库启动服务验收；P1 具体方案另经明确批准。阶段验证事实与未验证项记录在[实施验收记录](../implementation/acceptance.md)。

开发目录约定（按用户后续指定更新）：LoopFactory 的文档和后续代码直接维护在 `loop-factory/`，无需单独 worktree。Xpert Platform 改造必须在更新基线后使用独立 worktree；已有规划参考 worktree 可用于核对源码。此目录调整不改变“计划审核后再实施”的边界。

当前实施包含插件迁移、已批准的平台补丁、依赖安装、本地服务及插件安装测试。保留现有数据库数据。远端仓库创建、push、npm 发布和生产切换不在本轮授权内。

阶段交付目标：

- 独立构建、测试、打包和发布的 LoopFactory 仓库。
- Software Delivery、Coding Project、Code Review 三个场景及统一入口。
- 首批确定版本的 SOP、独立角色 Assistant、受控 CLI 执行与可核查证据。
- 管理看板、项目/Case 入口、原生 Pipeline 泳道和节点工作区。
- 开源执行环境兼容表、迁移手册、回滚流程和实际安装验收记录。

首版不承担：重写通用 Pipeline、完整复刻 LoopForge、任意 BPMN、自动生成后直接上线的流程、跨仓库原子提交、全自动生产发布、所有 Agent CLI 的同时支持。LoopForge 的资产自进化、定时任务市场、子 LOOP 运行时和双向 DSL 导入留待后续需求，不预建基础设施。

## 3. 当前源码基线与真实缺口

版本和可定位证据详见[源码基线](source-baseline.md)。以下是源码结论，不是当前部署的运行证明。

| 领域 | 已有 | LoopFactory 的工作或依赖 |
| --- | --- | --- |
| Project Pipeline | 版本定义、Round、节点规划、Operation、租约、恢复、人工关口、外部等待、证据校验 | 复用；贡献领域 SOP 和 adapters |
| Software Delivery 0.6.12 | Gitea 开发/PR、自测回执、审查返工、CI、合并、发布、线上 SHA 验证；业务 requestId 启动恢复 | 保留最新修复；解除 Computer 写死绑定；逐步支持 GitHub |
| Coding Project 0.4.1 | 本地验收、正式接受、产物、人工发布、安装/验收、精确版本 Git 交付 | 目前是 private 内置包；独立发布与宿主加载切换须审核 |
| Code Review 0.7.1 | 固定快照、并行正确性/安全审查、复核、CI、人工审批、受控发布、本地归档 | 最先独立迁移验证；作为通用审查能力的实际第二消费者 |
| Agent Runtimes 0.4.3 | Codex App Server、Claude SDK、Computer CLI 等适配与不确定状态处理 | 保留外部可选依赖，不整仓迁入；新执行方式在 LoopFactory 注册新 Provider，避免覆盖既有身份 |
| NsJail | 开源交互式 sandbox、命令、终端、服务、Linux 隔离 | 保持通用进程/文件能力；先验证复用，确有生命周期缺口才提交 P1 |
| AgentExecutionRunner | 公开 SDK 契约允许 computer/sandbox，具备启动、观察、停止、产物收集 | 已检出的具体 Factory 实现在 Pro；Provider 先验证现有公开执行路径，不把新增 Factory 作为默认前置 |
| 独立执行验收 | 平台已有抽象和任务决策流程 | 开源默认环境缺 verifier 是既有 formal acceptance 路径限制；新 SOP 优先用 Agent 报告，不因此预设增加 NsJail 业务验收器 |

特别限制：Coding Project 的 `local` 是交付范围，当前仍在 cloud Computer 执行，不代表宿主 Native；managed runtime 的部分角色解析拒绝 `project_pipeline` caller，不能直接把现有 managed preset 当作任意 Pipeline 节点；`nsjail-compute` 是短时 Sandbox Jobs，不用作长时编程 Agent 后端。

## 4. 借鉴 LoopForge 的内容与映射

| LoopForge 概念 | LoopFactory 对应 | 实施原则 |
| --- | --- | --- |
| 项目、需求、Run | Xpert Project、Coding Case、Pipeline Instance/Round | 复用身份与权限；领域记录引用平台运行 |
| LOOP/SOP | 版本化 Project Pipeline 定义与场景配置 | 原生 DAG，不引入另一套运行 DSL |
| 角色、规则、Skills、MCP | 独立 Assistant 角色模板及版本化资源引用 | 资源复用，最小权限；凭据不进入资源包 |
| Executor + Sandbox | Agent Runtime Strategy + 已授权执行环境 | 区分模型协议、进程传输和 OS 隔离 |
| Agent/脚本/人工节点 | assistant/work/service/human_gate 等现有节点 | 使用真实完成条件与证据，不以文字声明完成 |
| 条件分支、返工 | 确定性 policy/router、新业务 Round | 保持 DAG；旧证据失效，不修改历史结果 |
| 运行时间线、产物与交接 | 平台执行记录、Artifact、Review/Delivery Receipt | 原始结果可追溯，恢复不重新制造业务副作用 |
| 个人 Runner | 后续远程执行适配 | 控制面仍在 Xpert；Runner 不调度业务 DAG |
| 对话经验沉淀为 SOP | 协调助手提出 SOP 草案，校验后显式发布 | 已运行模板不可原地改写；首版仅内置和受控变体 |

LoopForge 的可借鉴重点是产品体验与执行边界，不是 Go 调度代码移植。它的共享工作区、条件变更后文件仍留存等语义，不直接成为 LoopFactory 的默认行为。新的写分支使用受管工作副本，审查/验收固定候选内容。

Native 参考也有边界：LoopForge Seatbelt 主要约束写入，bwrap 当前只读挂载宿主根目录且没有独立网络 namespace。不能把这些默认策略当作托管多租户安全保证；LoopFactory 首期选用已有 NsJail，Local Shell 仅保留可信开发测试用途。

## 5. 仓库与包组织

### 5.1 拟定目录

```text
loop-factory/
  README.md / README.zh-CN.md / CONTRIBUTING.md / SECURITY.md
  AGENTS.md / LICENSES.md / THIRD_PARTY_NOTICES.md
  package.json / pnpm-workspace.yaml / pnpm-lock.yaml
  packages/
    software-delivery/        # 保留 @community/apps-software-delivery
    coding-project/           # 保留 @xpert-ai/plugin-coding-project，加载切换待批
    code-review/              # 保留 @xpert-ai/plugin-code-review
    loopfactory/               # 新统一入口、目录、跨场景只读概览
    coding-runtimes/          # CodingCLI Providers、账号实体/服务与管理 Views
    coding-contracts/         # 内部版本化领域 schema，至少两处复用后提取
    coding-services/          # 内部共用领域操作，按职责分模块
    sop-presets/              # 内部 SOP/角色/Skills 资源及校验器
    shadcn-ui/                # 本仓可编辑 UI 源码，内部包
  tools/
    plugin-dev-harness/       # 编译入口生命周期验证
    verify.mjs / pack.mjs / verify-archives.mjs
  examples/                  # 合成仓库/需求和可重复验收案例
  docs/
    plans/ / architecture/ / sops/ / operations/ / migration/
  .changeset/ / .github/workflows/
```

以上为设计，不是本轮已创建的代码骨架。初期只保留真实需要的模块；`coding-services` 不变成通用服务定位器或另一套插件框架。没有两个实际消费者的逻辑留在所属场景包。

### 5.2 从 xpert-data 继承的工程方式

- Corepack + 锁定 pnpm，仅使用 pnpm workspace 原生递归命令管理构建、类型检查和测试；按依赖顺序逐包执行，不引入另一套任务编排器。具体版本按兼容验证确定，不直接照抄另一仓库锁文件。
- 公开 SDK/Contracts 为平台边界，SDK 不打入插件 bundle。消除 `workspace:^` 对平台父仓库的隐含依赖；独立安装必须能解析公开依赖。
- UI 源码和 theme/i18n 适配留在本仓，不能用相邻 checkout alias 或符号链接维持构建。
- compiled-entry lifecycle、生成资产校验、真实 npm tarball 干净安装都是发布门槛。
- 来源历史过滤导入只在临时 clone 执行；记录原 commit、原路径和新路径，不改写原仓库历史。
- 迁移完成后每个 npm 包只有一个发布仓库；旧仓库保留说明和必要兼容入口。

### 5.3 包边界与安装组合

三个场景插件保持可以独立安装。统一入口拟名 `@xpert-ai/plugin-loopfactory`（发布前确认名称可用性），显示 SOP 目录、当前安装状态、能力预检、授权项目和跨场景概览；不持有三个场景的业务表，也不负责再次调度。

SOP 定义最终由拥有业务操作的场景包注册，`sop-presets` 只是构建期复用。通用 schema 和 helper 内部打包，避免为了安装三个插件再增加一串必须独立安装的基础插件。

跨场景优先交接已授权的文件/Artifact 引用与报告，不为读取一份审查结果增加专用能力 API。必须发生运行时调用时，不得依赖 Nest 类身份、私有服务或私有表；先使用现有平台 extension point 和 evidence 绑定。若有文件交接确实无法满足的真实调用需求，再定义最小公开契约；平台接口不足时进入 P5 审核，不通过私有导入绕过。

既有 `agent-runtimes` 保持独立生态包，作为使用其已实现 Provider 时的可选依赖，不整仓迁入或 fork。新增 `packages/coding-runtimes`，拟发布名 `@xpert-ai/plugin-loopfactory-runtimes`（实施前查重），通过现有 Agent Runtime Strategy 扩展点提供新的 CodingCLI 执行方式。只读 Review 不依赖该包。新 Provider 使用不冲突的稳定标识，保留旧绑定和原 Provider；不覆盖现有 `codex`/`codex-computer` 等身份。

优先复用已有公开接口或已公开的协议组件，不跨包引用 agent-runtimes 私有源码。按 CLI 协议分模块，环境 transport 仅在有实际支持时组合；不为每个“CLI × 沙箱”组合复制完整 Provider，也不声称新 Provider 自动支持所有环境。平台无需为新 Provider 新增注册表或按名称识别的业务分支。

### 5.4 稳定身份与许可证

品牌统一只改可见介绍，不自动改 npm 名、artifactNamespace、表名、Provider ID、projectType、Assistant/template key、Pipeline ref、Artifact schema 或 webhook 地址。新增 SOP 使用新 key，既有模板版本留存。

Coding Project 当前 `private: true` 且纳入平台镜像构建；删除 private、发布公开包、从平台移除内置副本并非普通目录移动，须走 P0。

xpert-data 的 MIT 许可不自动覆盖本次来源。Software Delivery、Coding Project 等现有元数据含 AGPL-3.0；Code Review 须核查仓库/目录及各文件声明。默认保留来源声明，建立逐包许可证清单；在权利与授权确认前不统一改 MIT、不复制 Pro 私有实现。文档不替代正式授权确认。

## 6. 总体架构与状态所有权

```mermaid
flowchart TB
  UI[LoopFactory 入口 / Assistant / Workbench] --> APP[三个 Coding 场景插件]
  APP --> DEF[SOP 定义 / 角色 / policy / evidence adapters]
  DEF --> PIPE[Xpert Project Pipeline]
  PIPE --> TASK[Assistant Task / Project Task]
  PIPE --> SVC[受控 Git / CI / 发布操作]
  TASK --> INV[Agent Invocation]
  INV --> STR[LoopFactory 插件注册的 Agent Runtime Provider]
  STR --> RUN[复用公开的通用执行环境接口]
  RUN --> NS[NsJail：通用进程 / 文件 / 隔离]
  RUN --> PRO[已有 Pro Computer]
  RUN --> REM[个人 Runner：后续可选]
  APP --> HANDOFF[LoopFactory 文件交接 / 报告收集]
  HANDOFF --> TASK
  HANDOFF --> ART[平台 Files / Artifacts / 授权]
```

| 所有者 | 拥有的事实 | 不拥有的事实 |
| --- | --- | --- |
| Xpert Platform | 身份权限、Project、流程运行/轮次/操作、执行身份、租约、文件和产物存储 | Coding 业务通过标准、具体仓库发布策略 |
| 场景插件 | 任务/交接文件、候选引用、报告归档、现有 SOP 的路由与交付记录 | 平台节点生命周期的镜像真相、替 Agent 重新推理业务结论 |
| Agent / CodingAgentCLI | 理解需求，选择工具和测试，判断问题、验收结果、修复及获准交付；输出报告 | 改写身份/权限、伪造人工批准或外部回执 |
| NsJail | 通用进程、文件访问边界、隔离、资源和退出观察 | 业务通过标准、SOP 状态、Git/PR、测试/验收/发布决策 |
| Runtime Provider（插件侧） | CLI 协议、公开环境接口适配、会话/句柄、活动、观察、取消与结果文件传递 | 人工批准、业务验收结论、扩大环境授权 |
| Workbench | 选中对象、筛选、布局、编辑草稿 | 独立推算节点可执行性、审批权限、结果有效性 |

平台 Pipeline 仍持有 SOP 的阶段依赖、角色交接、等待和轮次。节点内的工具选择、测试方法、修复迭代、业务验收和获准交付由 Agent/CodingAgentCLI 自主决定，任务书给出目标、上下文和必要约束，不写死工具调用顺序。Agent 将判断写入结果文件，LoopFactory 校验交接身份、版本和文件完整性后记录，router 按已声明的 decision 映射推进；router 不重新判断代码质量。协调 Assistant 可解释结果、建议下一轮或请求人介入，但不另建流程状态机。每条业务 AI 泳道对应独立 Assistant；CLI 内部 subagent 不自动获得其他角色的授权。

## 7. Case、资源与证据契约

### 7.1 Project 和 Case

Xpert Project 是权限和文件空间边界；Coding Case 是一次可验收的工作，可表示一个需求、PR 审查、缺陷或交付候选。一个项目可有多个 Case，不强制每个 PR 新建项目。

每个 Case 固定：场景类型、业务 requestId、受信任 project/workspace 绑定、模板版本、当前 subject revision、授权仓库和目标、角色绑定及 policy revision。每次运行引用平台 instance/round/operation/task/invocation；这些 ID 由平台或服务解析，不能让模型任意指定租户或替换绑定。

每个可写工作尝试使用独立工作副本；同一 attempt 的技术恢复复用原目录、任务和回执。只有正式业务返工创建新 Round 和候选修订。Git worktree 便于并行，但共享 Git 元数据本身不构成安全边界；敌对任务/独立验证需要隔离副本、只读 snapshot 或不同受限挂载。

### 7.2 文件化交接与证据（LoopFactory 内部约定）

以下概念首先落为 Markdown/JSON 报告、候选代码或包、日志与 manifest 文件，通过现有 Project Files / Artifacts 交接；不是要求平台逐项新增实体或 NsJail RPC。仅界面定位、流程分支和追溯必需的信息结构化，业务分析正文交给 Agent 阅读。具体目录和最小封套见[文件交接设计](file-handoff-and-agent-autonomy.md)。

| 证据 | 内容与校验重点 |
| --- | --- |
| RequirementSpec | 原需求、验收项、范围、风险、明确排除项、修订号 |
| ChangeSetSnapshot | 仓库身份、base/head SHA 或本地内容 digest、diff manifest、来源 |
| ImplementationReceipt | Project Task/Invocation、工作副本、候选 SHA、修改摘要、产物引用 |
| ReviewReport | snapshot 引用、问题/严重程度/位置/依据、coverage、reviewer execution |
| VerificationEvidence | 精确候选、命令/环境修订、真实测试结果、日志引用、退出与产物证据 |
| AcceptedCandidate | Agent 验收报告、精确候选引用；若涉及平台 formal acceptance，另记录真实决策，不将文件里的通过直接冒充平台接受 |
| DeliveryReceipt | 目标、批准引用、已执行操作、远端 ID、SHA/hash、确认状态 |

复用现有 schema 时保留原版本；统一 schema 通过显式 adapter 连接，不批量改写历史 JSON。证据要同时绑定业务输入、版本和生产者。`Agent succeeded`、`测试通过`、`正式接受`、`人批准发布`、`远端确认`是不同事实。

运行未知时不能假设失败，也不能自动重放 push、发 review、安装或发布。采用持久化 intent、幂等键、可检查 receipt；外部 API 不支持幂等时保存稳定 marker 并检查真实结果，无法确认则显式阻塞。

### 7.3 SOP 资源发布

SOP 目录记录：key/version、场景包、输入/输出、角色、图定义引用、所需能力、风险关口、返工策略、执行预算、兼容主机要求、示例与验收测试。

首版直接生成/注册现有 Project Pipeline schema，不定义新运行时 DSL。资源包打包 Assistant 模板、Skills、任务书与交付文件示例；业务判断由 Agent 执行，服务端保留最小文件契约、授权、身份和版本校验。Secrets 保留引用；模型、环境、连接绑定在安装/项目配置时授权。

已发布定义不可原地修改，包括进入摘要的显示标签。修改拓扑、角色职责或完成语义需新版本；活动 Case 继续使用旧版本。新版本资源安装不静默替换已经发布的 Assistant 实例配置。

### 7.4 外部系统、预算与并发

GitHub/Gitea adapters 复用各自已有 Connector/集成授权，统一的是 Coding 领域输入输出，不能把两者的检查状态、保护规则和发布身份假设成相同。读快照、开发分支写入、审查发布、受保护合并和生产发布分配不同的权限。webhook 仍由场景插件验证签名、持久化 inbox 和去重，平台 Pipeline 负责业务推进；不把 provider webhook 逻辑塞入通用引擎。

默认从单 Case 一个可写执行开始；只读审查可并行。同 PR 不同 SHA 的处理保持现有串行和过期判定，多个独立 Case 可受平台配额约束并行。平台现有预算控制最大并发、执行时长与重试；SOP 明确业务返工次数。LLM Token/费用只展示有来源的 usage，CLI 账号模式无法观测费用时标为未知，不能以零费用展示。

预算耗尽、模型不可用、缺凭据、外部 rate limit、执行结果未知分别返回结构化阻塞与可执行的恢复选项；不自动换模型、认证方式或执行机器来规避限制。审计关联 Case、Round、Operation、Invocation、候选 SHA/hash 和外部回执，日志不保存原始凭据。

## 8. Coding SOP 产品组合

模板 ID 为拟定稳定 key；实施时须与现有命名空间校验。既有软件交付 2.0.0/2.0.1、Coding Project 和 Code Review 模板继续可解析。

| SOP | 目标结果 | 所属场景 | 优先级 |
| --- | --- | --- | --- |
| `loopfactory.review-pr@1` | 固定 PR 版本的审查与受控评论 | Code Review | 第一条闭环 |
| `loopfactory.review-local@1` | 固定本地变更的审查归档 | Code Review | 第一阶段扩展 |
| `loopfactory.feature-pr@1` | 验收通过的需求实现与 PR | Software Delivery | NsJail 路线首条闭环 |
| `loopfactory.bugfix@1` | 可复现问题的修复与回归测试 | Software Delivery | 第二阶段 |
| `loopfactory.frontend@1` | 前端实现、可访问预览、功能与视觉验收 | Software Delivery | Browser/Preview 能力具备后 |
| `loopfactory.package-local@1` | Agent 验收报告与导出的软件包/插件；平台正式接受另标 | Coding Project | 文件交接与 Agent 执行验收闭环后 |
| `loopfactory.release@1` | 精确候选安装、目标验收及 Git/PR 交付 | Coding Project / Delivery | 单独发布授权具备后 |
| `loopfactory.design@1` | 经评审的需求/技术方案，无代码副作用 | Software Delivery | 后续轻量扩展 |

首个开源预览以 review-pr/review-local 为范围；通用执行与文件交接闭环实测通过后才承诺 feature-pr/package-local；P1/P2 仅在实际暴露平台缺口时提出，保留旧 formal acceptance 语义的模板需另验证其既有要求。其他 SOP 按依赖完成情况逐项发布，不把目录里出现模板当作可运行承诺。

### 8.1 PR 审查与本地审查

流程：接收 PR/快照 → 固定 base/head → fork 正确性审查、安全审查、CI 观察 → join → 独立复核 → 确定性 readiness → 人工确认/明确仓库策略 → 发布评论 → 确认回执。

readiness 只检查已提交报告属于当前候选、来源与权限有效，以及模板明示的外部检查/批准条件；是否存在业务问题、是否建议通过由审查 Agent 给出。新 SOP 通过文件交接承载判断，不在 readiness 里另写代码质量判定器。

正确性、安全、复核为独立 Assistant，只有固定版本读工具和提交报告权限。CI 为 service/external_wait，不给审查 Agent 合并凭据。缺 diff、缺测试和未检查覆盖必须展示；无有效证据不能声称“无问题且已验收”。

本地模式固定 snapshot digest，发布节点替换为归档，不假设存在远端 CI。CI 不适用需由模板明确表达，不能伪造成功。新 head 到来生成新 subject revision，旧 review 标记过期且不能发布到新 head。自动评论必须有明确仓库策略和审计来源，不制造虚假人工审批。

### 8.2 需求实现到 PR

流程：需求规范化 → 风险/范围判断 → 必要的范围审批 → 方案 → 编程 Agent 实现与自测 → 固定候选 → 并行代码审查与独立验证 → readiness → 创建/更新 PR → CI 确认 → 交付 PR。

默认终点是可审核 PR，不自动合并/部署。沿用现有 Software Delivery 的 Gitea 全流程模板作为兼容 SOP，保留其 CI、受保护合并、发布和线上 SHA 核验语义，不因新的轻量终点改变旧 Case。

ReviewReport 优先复用 Code Review 角色及其封存报告文件；完整软件交付还需要验收 Agent 产生 VerificationEvidence。Agent 提出返工后按 SOP 进入新业务 Round；技术故障只恢复当前尝试。新 SOP 不统一硬编码 3 次审查；修复方式由 Agent 根据证据判断，业务返工上限仅来自明确的模板/项目约定，存量模板的限额保持。达到已配置预算后由 Agent 说明阻塞并请人决定缩范围或结束。

### 8.3 缺陷修复

流程：收集问题与环境 → 复现/回归用例 → 根因与修复范围 → 实现 → 原失败用例及相关回归 → 独立审查 → PR/产物交付。

必须记录修复前后的证据。无法复现时返回 `needs_information` 或经批准采用替代验证，不让 LLM 将“推测已修复”转换为通过。修复过程中发现新增需求进入独立 Case 或重新批准范围。

### 8.4 前端交付

流程：页面与交互要求 → 实现 → 构建预览 → 真实交互测试及视觉检查 → 可访问性/回归 → 人工预览确认 → PR。

Browser/Preview 是显式可选能力；未安装就报告缺少能力。NsJail 现有 HTTP 服务代理不代表 WebSocket/HMR 或浏览器验收已闭环。截图只是证据之一，不能代替交互与请求结果。首版不强行改平台预览代理以满足此模板，必要时另列 P5。

### 8.5 包/插件本地验收

新文件型 SOP：规格文件 → Agent 开发/构建 → 封存候选文件 → 验收 Agent 自主安装/测试并写报告 → 记录验收结论 → Agent 导出 manifest 和不可变包。

现有 Coding Project 模板继续要求平台正式任务接受，不原地降低其完成条件；新 SOP 使用新版本与明确结果类型。若要将文件型验收结果接入既有正式接受 API，先按 P2 核对可用接口，不能把业务报告伪装为平台 verdict。

输出可验证的 package hash、产物版本和验收记录。仅在开发环境成功不够；审查报告也不替代执行验收。这个 SOP 的 local 表示交付留在已授权执行环境，没有生产安装、代码推送或发布授权。

### 8.6 发布与安装

输入具有对应 SOP 所要求验收结论的候选 → 交付 Agent 确定目标与影响 → 既定人工关口固定 package/hash、目标、覆盖/重启权限 → Agent 使用获准 CLI/工具安装或交付 → 验收 Agent 自主验证目标并写报告 → 保存真实 Git/PR/部署回执。现有模板要求平台正式接受时仍须先满足该要求。

不得重新打包来替代已批准候选。目标测试失败时记录真实失败，并按目标已配置的恢复方案处理；无已批准回滚方案时等待人，不自动扩大授权。`current-instance` 安装复用平台既有安装节点；不在协调 Assistant 增加任意宿主安装工具。

### 8.7 方案设计

流程：澄清 → 技术方案/接口/验收计划 → 风险及可实施性评审 → 人确认并冻结版本。完成后可以显式作为 feature-pr 的输入，不隐式开启开发。

## 9. 角色、权限与人机交接

| 角色 | 主要输入/输出 | 权限边界 |
| --- | --- | --- |
| Coordinator | 需求、Case、阻塞说明、交付汇总 | 创建/查询已授权工作，不代替人工批准 |
| Planner | RequirementSpec → 方案/验收项 | 无仓库写入与生产凭据 |
| Developer | 方案 → 候选代码、自测和产物 | 只写授权工作副本，可申请所需工具交互 |
| Reviewer / Security Reviewer | 固定候选 → 有依据的 Findings | 只读代码与证据，不执行仓库脚本 |
| Verifier | 固定候选 → 独立 VerificationEvidence | 在隔离验收环境执行必要命令，无合并/生产权 |
| Delivery Agent / CodingAgentCLI | 候选文件和已获授权 → 交付动作、delivery report、外部回执 | 自主选择获准工具；已有 service adapter 执行机械动作，不替 Agent 判断业务完成 |
| Owner（human） | 范围/风险、正式审查、发布决定 | 由平台记录并绑定当前版本 |

角色是职责，执行器是实现方式。Developer 首期支持 Codex 的一条真实执行路径，随后接 Claude；不把“Developer”编码成 `provider === codex-computer`。角色要求用明确契约表达，不能依名称或自然语言推断安全能力。

同一模型可服务多个角色，但独立验收需不同执行身份和隔离候选读取，不能由开发进程自填通过结论。暂停、取消和拒绝各有语义：请求取消不等于进程已退出；拒绝发布不必销毁已经验收的产物。

## 10. 执行环境与 Agent 接入计划

### 10.1 Provider 优先的分层边界

1. LoopFactory：SOP、角色/Skills、任务书、交接目录与报告；Agent 负责业务判断。
2. Xpert Project Pipeline / Project Tasks / Agent Invocation / Files / Artifacts：通用调度、执行归属、授权、绑定与持久化。
3. LoopFactory Agent Runtime Provider：使用现有 `IAgentRuntimeStrategy` 插件扩展点，实现 CLI 协议、参数/私有 HOME、获准认证配置、checkpoint 和结果文件传递。
4. 已有公开执行环境接口：提供获准的进程/目录/文件操作；由 Provider 使用或做插件内 transport 适配，不预设修改宿主装配。
5. NsJail / Sandbox provider：通用进程、受限文件、挂载、资源、网络与停止观察，不读取 Coding 报告。

先采用现有 `Pipeline → Assistant → ProjectTask → Runtime` 路径，避免把直接 runtime_binding 授权改造变成所有 SOP 的前置条件。现有 direct Codex/Claude process/SDK 路径并不自动经过 AgentExecutionRunner；新 Provider 必须明确使用哪条公开 transport，验证权限和版本；若现有公开路径不足，先记录具体缺口，不通过平台私有导入、伪造环境字段或重新注册宿主 Factory 绕过。

### 10.2 默认路径与可选扩展

此表描述当前实现与扩展边界，不是核心环境枚举。SOP 只按所需能力和获准 Runtime 绑定执行。

| 模式 | 计划用途 | 依赖与限制 |
| --- | --- | --- |
| Native Xpert Assistant | 只读审查、规划、协调 | 原生模型/工具，不要求编程 OS 环境 |
| OSS NsJail | 承载新 Runtime Provider 启动的开发/验收/交付 Agent | Provider 先复用公开通用能力；执行/文件接口缺口才提 P1/P5；Linux runner，现有部署仍可使用 Docker 容器 |
| 独立执行/认证扩展 | 在其他获准环境运行相同 SOP，必要时复用原系统账号 | 扩展声明能力、就绪状态和文件契约，独立安装与验收；核心无产品专用类型或依赖 |
| 个人 Runner（可选后续） | 私有仓库、个人工具链 | P4 真实通用接口需求另审；通过上述扩展边界接入 |
| Local Shell | 可信本机开发/适配测试 | 不作为多租户或独立验收的默认隔离承诺 |

先在插件侧实现新 Agent Runtime Provider 的最小执行路径，验证现有公开 NsJail 进程与文件能力能否满足长任务。确有缺口时，只补通用启动/观察/停止、日志、文件传输或稳定句柄；平台改动仍须审核。Provider 通过现有 Invocation checkpoint 保存回执，通过获准配置处理模型认证和 CLI 私有 HOME，并在插件内适配协议；候选封存、报告解析、验收和交付语义留在 LoopFactory/Agent。NsJail 不新增 reviewCandidate、acceptTask、submitPR 等领域 API，不根据命令输出判定业务成功。默认不把宿主 process.env、Git 主凭据或平台管理凭据整体透传。

模型 Gateway 认证与个人原生账号认证是不同模式；不能因为运行在沙箱就认为计费、配额和授权自动等价。固定 CLI 兼容范围和工具版本，运行健康检查后才展示为可选执行器。

### 10.3 工作副本与生命周期

Case workspace → attempt checkout → 独立 execution directory（日志、回执、临时配置）。Review 读取固定 snapshot；Verifier 使用独立可写测试目录，候选输入只读或可证明未变。

平台 checkpoint 先于发送业务输入；回执绑定 Invocation 与环境 instance，不能将旧回执用于替换后的环境。资源释放必须建立在退出/撤销确认上。断连未确认时保留 `unknown` 及恢复入口，不能借重试偷偷重启。

缓存只复用无凭据、按工具链与锁文件 digest 区分的构建内容；workspace/临时凭据设 TTL，日志与不可变证据按保留政策保留。删除工作目录不能删除历史验收依据。

这里的临时凭据是单次执行副本，不是长期账号连接。长期认证由 coding-runtimes 的 CodingAgentAccount 插件记录持久保存或引用受保护存储；认证刷新与清理须遵守第 10.5 节，不能把工作目录 TTL 等同于账号失效。

### 10.4 Agent Runtime Provider 实现蓝图

这里的 Provider 是现有 `IAgentRuntimeStrategy` 扩展点的实现，不是新建一套 Runtime Provider SDK。`coding-runtimes` 作为原生 Xpert 插件，通过现有 `@AgentRuntimeStrategy` 和插件模块注册供宿主发现；Provider 身份、来源和版本沿用现有绑定与恢复机制。首期做一个新的 Codex 执行方式，随后按同样边界增加 Claude。

| 现有接口/环节 | 插件侧职责 | 必须验证的边界 |
| --- | --- | --- |
| managedProfiles / resolveManagedDeployment | 声明可支持的执行方式，解析既有获准配置 | 发现过程只读；不启动进程、不自授权限；按真实 SDK 类型表达部署 |
| capabilities | 声明恢复、取消、交互等已实现能力 | 能力声明必须有实现与验证；未支持时不可伪装可用 |
| start | 解析受信任调用上下文，适配 CLI/环境并启动或恢复 | 先 checkpoint 必要句柄，再发送业务输入；有 previous 时观察原执行 |
| inspect | 查询同一进程/会话，归一化活动和结果观察 | 结果未知保持 unknown，不重放业务输入；无内存状态也不能误报成功 |
| cancel | 通过获准执行接口请求停止并观察 | 请求已发出与后代已退出分开；不能提前宣布取消完成 |
| respond（需要交互时） | 将批准/拒绝输入传给当前 CLI 交互 | 绑定当前交互和授权作用域，不能代替 SOP 人工发布审批 |
| context.checkpoint | 将可恢复句柄、状态及结果引用交还宿主持久化 | 不另建 Invocation 表/队列；句柄不包含凭据 |
| 文件结果传递 | 收集被明确选择的报告/产物引用，交给 LoopFactory 归档 | 只用获准文件接口；不根据报告内容替 Agent 做业务验收 |

CLI 协议适配与环境 transport 分开：前者处理 Codex/Claude 的命令、事件和会话，后者通过既有公开接口操作被授权的运行位置。首期只声明实际打通的 CLI/环境组合；切换环境不复制 SOP 或整套 Provider。内部 helper 按真实复用抽取，不新增平台级 transport registry。

实施顺序：

1. 验证 Provider 注册、发现、授权绑定和最小任务启动，明确使用的公开执行接口及文件空间映射。
2. 跑通任务文件 → CLI 自主执行 → 报告/产物文件 → Pipeline 结果引用，先不扩展平台业务 API。
3. 验证重复调用、previous 恢复、进程/宿主重启、取消、文件收集失败与未知状态；执行环境无法支持的能力明确不可用。
4. 形成“插件内已解决 / 现有接口足够 / 具体公共接口缺口”清单。只有最后一类进入 P1/P5，缺口确认不等于批准修改。
5. 用另一个 SOP 复用同一 Provider；接 Claude 时保留文件交接与执行环境边界，验证无需改变 NsJail 的 Coding 语义。

验收还包括新旧 Provider 同时安装、无标识冲突、旧版本绑定继续按原来源解析、SDK 跨包注册有效、部署配置缺失时明确不可选。既有平台调用者限制（例如 direct pipeline managed binding）仍有效，不能在 Provider 内伪造 scope 绕开。

Provider 可以解决协议和调用适配，但不会自动产生底层不存在的持久化进程或文件授权能力。若必须新增宿主接线，应提交最小公共契约与具体消费者，而不是预先移植 Pro Runner。

### 10.5 Coding Agent 账号复用（归属 LoopFactory，含管理 Views）

认证从单次 CLI 启动脚本中分离。每种 Coding Agent 在现有账号归属范围配置一次，所有能使用它的程序自动复用；项目、Assistant、SOP 不单独授权或绑定账号。仅保留一份插件自有 CodingAgentAccount 账号记录，不新增平台账号或项目授权/登录会话/凭据租约实体。

账号实体、受保护存储、CodingAgentAccountService、管理 View 及 CLI 认证适配均位于 coding-runtimes。利用既有插件实体注册和 View 扩展，同库持久化仍归插件维护。各场景通过 Runtime Provider 间接复用；默认来源是插件账号，未来外部来源按扩展契约接入，由原系统维护认证，不迁移秘密。平台提供既有身份、Invocation 和执行基础，不新增环境产品假设。P1 文件接口仍只覆盖业务交接目录，剩余通用私有文件/受管进程缺口见[P5-AUTH 0.6](p5-agent-auth-review.md)。

用户只需登录、查看状态、重新登录或退出。取消任务保留账号；重启读取原认证和执行状态；正常刷新不修改 Runtime 配置版本。缓存更新冲突由内部协调处理，使用既有调度和恢复设施，不增加用户管理对象。先验证一次登录供两个程序使用，再恢复 M4；个人 Runner 仍按 P4 后置。详见[简化方案与验收](coding-agent-auth-architecture.md)。

### 10.6 通用执行、认证与文件交接扩展

核心只消费已安装扩展的 Runtime/profile 引用、认证来源描述、就绪状态、文件交接适配和管理入口。来源 ID 是开放标识，引用是不透明非秘密值，不加入产品环境枚举、机器字段或专有连接模式。执行仍由现有 Runtime registry 与 Invocation 管理，不新建账号来源数据库、执行注册表或调度器。

扩展通过 LoopFactory 轻量公开契约贡献能力，依赖方向为外部适配器 → 核心契约；核心不反向导入适配包。View 按声明展示，特殊管理交互由扩展自己的 View 承担。扩展未安装时默认安装与执行照常；历史引用保留并显示不可用，不自动换账号或重放任务。

当前仅接受 loopfactory-codex 的文件交接需改为通用适配贡献，同时保留身份、修订和文件证据校验。先用一个全新 ID 的合成扩展证明无需修改核心类型、页面分支和 SOP；不以完成某个外部产品集成为证明前提。新增选择只影响后续执行，在途继续使用原 Provider/适配器/来源/实例。

详见[通用契约、发现与验收](runtime-auth-extension-design.md)。[Pro Docker / Cloud Computer](pro-docker-cloud-computer-compatibility.md)只作为未来独立外部插件的适配示例，其 SDK 差异、权限、认证模式和管理桥接均留在该适配范围，不构成 LoopFactory 核心依赖。

## 11. Workbench 与使用体验

统一入口展示 SOP 目录、所需插件/能力、项目授权和当前运行。创建前做结构化 preflight：模板兼容、角色已发布、模型/CLI、仓库权限、执行后端、预算、产物/验收能力。缺失项可定位，不用“已安装插件”代替运行就绪。

提供一个管理看板（ECharts）和一个运行泳道入口，优先复用平台原生 Project Pipeline 投影、节点操作、跳转和执行记录。新仓库只补 Coding 语义与领域工作区，不维护第二套通用编辑器。若复用的 host View 无公开嵌入方式，先使用已支持的精确导航；不能导入平台前端私有组件，新增交互契约须审核。

看板关注：待处理、人工等待、执行阻塞、运行未知、返工率、阶段耗时、已验证交付；指标由服务端实际证据聚合，显示口径与分母，不从前端卡片状态推算。

泳道显示真实角色 Assistant 与 Avatar、阶段、任务、菱形 router、授权操作、当前 Round、过期证据和执行记录。任务卡和角色卡指向同一平台 execution；CLI 内部 subagent 活动是该 execution 下的追踪，不冒充独立验收角色。节点打开模式明确：审查 diff 用 component，发布确认用 dialog，复杂安装/验证用 View。

三类节点工作区分别保留：Code Review 的 diff/findings/checks；Software Delivery 的需求/PR/CI/线上回执；Coding Project 的 manifest/hash/正式接受/目标验收。主聊天入口复用宿主，不另建聊天状态。

新增[“Coding Agent 账号”管理 View](../product-design/features/coding-agent-accounts.md)，由 coding-runtimes 提供列表、状态和登录/更换/退出操作，统一入口通过公开导航打开。账号不按项目复制，模型不接收认证材料或账号管理工具。按已安装扩展的描述显示来源与就绪状态，专有管理流程导航到来源 View；页面不按产品名称或发行版分支。

Remote View 采用本仓 shadcn、宿主主题、双语目录和分页查询；不依赖 iframe Web Storage。所有按钮和工具调用走同一领域服务，界面展示的授权不代替服务端复核。

## 12. 迁移与兼容策略

先“等价提取”，再“产品统一”，最后“执行后端扩展”。迁移不自动升级活动流程，不自动换助手模型、环境或连接。

1. 固定源码 SHA、release tag、包元数据、模板/Provider/namespace/表名和产物格式清单。
2. 临时 clone 中过滤相关历史，导入新仓库；保留来源 commit/path、许可和 docs 导航。原仓库不做 history rewrite。
3. 三个场景分别完成独立构建、dist lifecycle、tarball 安装。相邻仓库和全局 node_modules 不参与构建。
4. 使用隔离测试实例验证历史项目、Assistant、模板、在途 Operation、旧回执和新版本同时可读。
5. P0 批准后处理 Coding Project 内置加载切换，确保任一宿主只加载一份相同包身份。
6. 审核发布切换：新仓库成为唯一发布源，旧仓库停止重复发布；记录版本与 tarball hash。旧包名继续使用，版本只前进。
7. 经阶段验收后再切新建项目的默认 SOP；现有 Case 留在原定义。新证据通过 adapter 兼容，不做全量重写。

回滚区分：回滚界面/新建默认值、停用新 SOP、回滚插件二进制和回退数据库。新格式已写入后，旧二进制未必可读；必须先停新任务并用兼容矩阵验证，不能简单覆盖旧包。在途未知操作先核查，不能因回滚重复发布。

## 13. 版本、兼容与发布

默认采用独立语义化版本 + Changesets，一次变更涉及哪些包就发布哪些包；首次提取不强行让 0.4.x、0.6.x、0.7.x 对齐。待公开发布权、依赖关系稳定后，再决定是否像 xpert-data 一样建立 linked group。仓库品牌版本不能取代包版本。

SDK/Contracts 基线以当前源码 3.40.0 为候选，实施前确认实际发布与主机实现；声明 peer range 不等于服务端具备能力。兼容表至少包含：host 版本/commit、插件版本、SOP/schema 版本、CLI 版本范围、执行环境、安装与真实验收结果。

发布流水线：类型/单测 → SOP/schema 与历史兼容校验 → 构建/资产 → dist 生命周期 → tarball 安装 → 浏览器 fixture → 必要的真实主机验收 → review version PR → 发布已核验的同一 tarball。

CI 使用最小权限；公开发布可采用 npm OIDC，须在新仓库重新配置发布者。新仓库访问权不等于 npm 包发布权。外部发布失败但结果未知时核对 registry integrity，不直接重发或临时涨版本掩盖问题。

## 14. 验证与可交付标准

| 层级 | 验证内容 | 证明边界 |
| --- | --- | --- |
| 静态与 schema | DAG 无环、引用存在、版本不可变、namespace/表名/能力声明一致 | 不证明 CLI 可运行 |
| 领域单测 | 固定快照、路由、权限、审批、回执、返工/技术恢复区别 | 不证明外部服务真实行为 |
| dist / archive | 编译入口加载、runtime dependencies、assets、独立 tarball 安装 | 不证明真实租户授权 |
| UI fixture | 看板、泳道、diff、状态、主题、i18n、精确记录导航 | 不替代安装后的 host bridge 验证 |
| OSS 集成 | 开源主机、NsJail、真实 CLI、文件交接、自主验收与受限交付 | 先验证现有能力，实际必要的平台补丁须获批 |
| 外部系统 | GitHub/Gitea/CI/安装目标真实回执 | 仅对已授权测试目标有效 |
| 核心扩展性 | 无外部扩展安装；合成来源贡献；版本冲突/缺失；切换与原执行恢复 | 证明核心无产品假设，不代表具体外部后端可用 |
| 外部适配（独立） | 按适配插件分别记录 SDK/环境/认证、文件、权限与恢复结果 | 不作为核心默认路径的验收前置条件 |

必测故障：启动已发生但 Worker 丢失；重复启动同一 requestId；旧 lease 回写；取消后子进程仍运行；Runner 断连；head SHA 改变；审查/审批过期；发布成功但回执丢失；产物验收后被替换；缺失 diff/CI；跨租户/项目引用；候选目录软链接越界；恶意仓库脚本读取宿主凭据；重复 webhook；插件升级期间恢复旧 Round。

首条验收场景 A：固定 PR → 原生多角色审查 → CI → 人工确认 → 一次远端评论 → 重新观察不会重复发布。

首条执行场景 B：任务文件 → NsJail 内 Codex 自主实现 → 候选文件与实现报告 → 独立 Agent 阅读、运行验证并写验收报告 → 交付 Agent 导出/创建 PR 并写回执；中断后观察原 Invocation 和已封存文件，不重启未知执行，不复用过期验收。兼容旧 Coding Project 时另测平台正式接受，不混同两类结果。

“可运行模板”须有真实主机验收记录；mock、源码存在、健康端点和历史截图只能证明各自覆盖的层。

### 14.1 主要风险与处置

| 风险 | 处置与发布阻断条件 |
| --- | --- |
| 独立仓库依赖曾由父 workspace 隐式提供 | 干净 tarball 安装验证；缺 runtime dependency 不发布 |
| Coding Project 内置与外部双加载 | P0 先确定互斥来源；身份冲突不激活新包 |
| 大 PR、截断 diff、未完成检查被当作通过 | 显式 coverage 和策略判断；证据不足不得满足严格门禁 |
| 旧模板或证据随重构变化 | 历史 definition digest/fixture、保留旧版本与 adapter |
| NsJail 可运行 shell 但不能恢复长任务 | 真实故障注入验收后才开放 Coding 能力 |
| 发布操作重放或错误目标 | 固定授权目标/版本、稳定 receipt、未知状态检查优先 |
| 平台审批阻塞完整执行路线 | 独立推进 M1/M2，不放松隔离或验收标准 |
| 多来源许可/发布权未确认 | 保留来源清单，阻断公开迁移和发布，先完成可审阅准备 |

## 15. 实施阶段与依赖

| 阶段 | 交付内容 | 前置条件 | 退出标准 |
| --- | --- | --- | --- |
| M0 已完成 | 本计划、基线、worktrees、平台审核项 | 已完成仓库同步 | 用户已审阅并授权实施 |
| M1 独立仓库提取 | 工具链、来源历史、三个包的等价提取、许可清单 | 计划批准；Coding Project 激活待 P0 | 无 sibling 依赖，独立 build/test/pack |
| M2 Review 预览版 | review-pr/local、统一入口最小版、看板与原生流程入口 | M1；现有公开接口可满足 | 验收场景 A、旧记录兼容 |
| M3 Provider 与文件交接 | coding-runtimes 首个 Codex Provider、公开环境适配、任务/报告文件、取消恢复 | 先插件侧接入；公开接口缺口形成证据后才申请平台补丁 | Provider 生命周期验收及场景 B 的文件交接、执行与隔离部分通过 |
| M3A 插件账号与 Views | 自有账号、管理 View、持久复用；最小扩展契约与合成来源验证 | 插件内实现；真实执行所需 P5-AUTH 0.6 通用接口差异须审核 | 一次登录供两个程序使用，重启/取消/刷新/退出通过；合成扩展无需修改核心分支 |
| M4 交付闭环 | feature-pr/package-local，接入复用审查，保留 Gitea 兼容 | M3/M3A；P0 加载方案批准 | 验收场景 B 完整通过 |
| M5 SOP 扩展 | bugfix/frontend/design/release，Claude 支持 | 各模板能力与发布授权具备 | 每个 SOP 有独立验收矩阵 |
| M6 可选 | 个人 Runner、Native、直接 runtime_binding | P3/P4 按需批准 | 断连恢复、设备边界及跨后端兼容 |
| E1 外部适配（独立可选） | 具体外部环境/认证来源适配插件 | 核心扩展契约可用；该适配涉及的平台补丁另审 | 独立安装/发布和验收，不阻塞 M5；示例见 Pro 适配文档 |

原 M4P 不再作为必经阶段；E1 是可选外部交付，核心不等待 Pro 或其他环境接入。

不承诺未经验证的日历工期。M1/M2 可在平台改造待审期间推进；M3 以新增插件 Provider 优先，不预设宿主接线改造；仅当公开接口不足并有可复核证据时，提交必要的 P1/P5，不能以 Local Shell 冒充沙箱交付。旧正式接受桥接按实际需求单列 P2。一个阶段的批准不自动批准后续发布和平台变更。

## 16. 审核事项

本次建议确认：产品定位与三个插件的保留方式、首批 SOP 优先级、独立版本策略、NsJail 优先路线和 M1/M2 的实施范围。LoopFactory 内部目录与代码组织允许在上述边界内调整。

平台部分按[审核清单](platform-change-review.md)逐项处理。P0、P6 和[具体 P1 方案](p1-sandbox-runtime-review.md)已批准。P2 是文件验收接入既有正式接受的可选桥接；P3/P4 后置，P5 仅在发现具体公共接口缺口时提出。

用户已明确账号在 LoopFactory 内存储并由 Views 管理；一次配置供对应 Coding Agent 程序复用。平台账号实体及管理功能已移出改造范围；P5-AUTH 0.6 审核真实缺失的通用执行接口，外部适配如遇所属平台的具体缺口再单独审核；P5-COMPUTER 仅留在 Pro 示例中作为条件项，不是核心待办。旧四实体方案不再推进。

按已授权阶段持续实施，分别记录构建、制品、真实宿主加载、Assistant 发布、沙箱执行和业务验收。未经验证的后续阶段不得标记完成。
