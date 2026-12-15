# 声明式 SOP 与总 Assistant 规划方案

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

[English](2026-12-09-declarative-sop-authoring-en.md) · [文档入口](../README.md)

Xpert Platform 提供通用的声明资源、统一目录，以及发现、校验、发布和配置 Pipeline 的工具能力。LoopFactory 为总 Assistant 配置这些平台工具，并提供 Coding SOP 规划指导、内置模板和可复用 Coding 执行能力。后端交付、前端交付、缺陷修复和产品方案作为目录中的预置版本。用户和总 Assistant 使用同一套声明格式创建流程、调整角色与阶段，并配置到 Xpert Project Pipeline。

本方案接续用户对灵活扩展、统一内置管理和 Assistant 自主规划的要求。规划方向更新为先建立声明式复用能力，再逐步提供各 SOP 的默认流程。以下工具、资源扩展字段和新增适配器属于待实施方案。

## 1 已有能力与实际限制

### release-video 已经实现的文件应用

`release-video` 2.4.0 使用 Agent Plugin 文件包，`plugin.json` 中的 `extensions.xpertai.version` 为 3。其声明关联如下。

| 文件 | 职责 |
| --- | --- |
| `plugin.json` | 包身份、版本、Assistant 模板、Project 应用与展示信息 |
| `xpertai/project.json` | 应用/项目类型、Pipeline 与表单路径、Skill、各阶段说明及交付文件 |
| `xpertai/pipeline.json` | Xpert 原生 Pipeline 定义和默认绑定 |
| `xpertai/form.json` | 用户可配置的 Assistant 槽位和参数 |
| `xpertai/document.json` | 需求文档目录与模板建议 |
| `templates/*.json`、`skills/**` | Assistant 模板、业务说明、引用资料及在执行环境使用的脚本 |

当前流程是“方案准备 → 项目负责人审批 → 制作交付”。宿主固定的 `platform.file-stage-start@1`、`platform.file-stage@1` 等适配器读取阶段说明，创建并收集任务。该包安装无需为视频业务新增 Nest 服务和数据库实体。阶段通过依赖正式 Project Task 接受，`requireExecutionReview` 可进一步要求独立执行评审。[文件应用说明](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/agent-plugins/release-video/README.md) · [Pipeline 声明](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/agent-plugins/release-video/xpertai/pipeline.json) · [阶段适配器](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-stage.adapters.ts)

### 灵活扩展的约束来自声明加载与阶段契约

| 已核对源码 | 对本方案的影响 |
| --- | --- |
| `parseProjectApp` 只接受 `work`、`human_gate`、`terminal`，限定固定 file-stage 适配器。`validateProjectFileFlow` 要求顺序工作流，非通过审批分支直接终止 | 现有 release-video 文件协议适合顺序阶段与人工审批。并行审查、通用条件路由、外部 CI 等待需要扩展声明加载范围 |
| 原生 Pipeline DSL 已有 `fork`、`join`、`router`、`external_wait` 等节点 | 复用现有 DAG、数据流校验和调度能力，重点增加可声明的适配器与资源发现 |
| Project App 导入要求自己的 `agent-plugin/<name>:<app>` 项目类型，运行时再次核对应用身份 | 为同一 LoopFactory 项目安装多种 SOP，需要可独立于新 Project App 的 Pipeline 模板资源 |
| `ProjectPipelineCommands.configure` 接收完整配置，校验后持久化 Definition 与 Binding。`Catalog.configure` 从目录模板和允许字段生成配置 | 已有有效适配器的配置可复用这些接口保存。完整资源包还需要安装、版本固定和阶段资源解析 |
| Definition 同 key/version 内容不可变，绑定请求具有幂等身份 | 模板版本与配置保存已有基础。新工具应直接返回这些持久化回执 |
| LoopFactory 的 SOP 数组与工具枚举写在代码中，预检含特定 SOP 分支 | 新 SOP 动态发现、工具参数和预检应来自同一目录描述 |

依据：[文件应用解析](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-app-parser.ts) · [顺序约束](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-pipeline.validation.ts) · [原生节点类型](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/contracts/src/ai/project-pipeline/node.schema.ts) · [Project App 身份校验](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin-parser.ts) · [保存定义与绑定](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/pipeline/runtime/pipeline-managed-start.service.ts) · [现有 SOP 目录](../../packages/loopfactory/src/catalog.ts)

## 2 用户看到的产品结构

LoopFactory 总 Assistant 是 Coding SOP 的统一入口。用户可以说“为这个项目设计一条后端交付流程，开发后并行做安全与正确性审查，审批后提交 PR”。Assistant 通过配置的平台工具读取项目能力与模板，决定复用或创建，展示流程、角色、产物和需要用户决定的业务事项。已有授权足够时，可以继续校验、发布到获准范围、配置和启动。

平台统一管理声明资源，SOP 管理页显示内置、团队和项目来源，提供查看、复制、编辑草稿、校验、版本差异、发布、绑定及停用入口。每个条目有稳定身份、版本、来源、适用项目、依赖和可用状态。已运行版本可追溯。LoopFactory 的 Coding 入口按适用性展示同一平台目录及其状态。

| 责任方 | 提供的能力 |
| --- | --- |
| Xpert Platform | 通用声明契约与目录、workarea 文件访问与发布快照、校验/发布/配置工具、版本存储、权限检查、Pipeline 与 Invocation 执行 |
| LoopFactory | 总 Assistant 模板及平台工具配置、Coding SOP 规划 Skill/提示词、内置 Coding 模板、Coding 领域适配器与验收规则 |
| 总 Assistant | 根据任务与项目能力自主选择模板，在 workarea 编辑文件，调用平台工具发布、绑定和启动，依据回执修正方案 |

平台工具保持领域通用，release-video 等其他领域的 Assistant 也可配置同一套能力。Coding 需求、候选版本、代码审查、PR 和 CI 的业务判断由 LoopFactory 提供的指导与适配器承担。

| 资源层次 | 内容 | 管理方式 |
| --- | --- | --- |
| SOP 模板 | 阶段图、角色槽位、阶段说明、交付要求、默认限制和允许配置项 | 内置与自定义使用同一格式和校验器，按版本发布 |
| 项目绑定 | 项目选择的模板版本、具体 Assistant/Runtime、人工角色、参数和预算 | 保存在 Xpert 的 Pipeline Binding 中 |
| 运行 | 本次需求、绑定快照、Round、节点、执行与产物 | 由 Project Pipeline 和 Agent Invocation 管理 |
| 执行能力 | 文件任务、独立评审、固定候选、PR、CI、发布等已安装适配器 | 核心模块或独立能力扩展提供，目录公布输入输出与约束 |

一个总 Assistant 可以服务多条流程。需要独立评审的节点仍绑定独立角色，具体 Assistant、模型与 Runtime 由当前项目配置确定。阶段助手只完成被分配的工作，调度继续由平台推进。

## 3 声明文件如何组织

Assistant 直接在当前 workarea 中创建和编辑 SOP 文件，Xpert Platform 的发布工具从获准目录取得固定快照，复用平台已有的 Agent Plugin 导入、校验和版本化存储。文件包仍可通过 ZIP/Git 导入，workarea 是新增的编写与发布入口。平台增加可独立安装到既有项目类型的 Pipeline 模板组件。建议字段名为 `extensions.xpertai.pipelineTemplates`，以新 schema 版本声明。该字段是提案，现有导入器尚不支持。

```text
loopfactory-sops/
  plugin.json
  sops/
    backend-delivery/
      sop.json
      pipeline.json
      form.json
      stages/plan.md
      stages/implement.md
      stages/review.md
      stages/deliver.md
    frontend-delivery/...
    bugfix/...
    product-design/...
  templates/                 # 可复用角色模板
  skills/                    # 业务指导与执行资料
```

`pipeline.json` 继续采用原生 `ProjectPipelineConfiguration` DSL。`sop.json` 补充目录元数据、依赖、阶段说明资源和完成契约，并引用 Pipeline 与 form。此文件负责模板资源装配。实际节点顺序、并行、路由和等待均只写在原生 Pipeline 中。

`sop.json` 的最小信息为稳定 key/version、双语标题/说明、适用项目类型、Pipeline/form 路径，以及阶段资源映射。阶段映射以 node key 定位说明文件，声明需要的输出、完成条件和已注册能力依赖。新增字段须先进入共享 Contracts。包的来源、安装身份和内容摘要由宿主写入。

运行配置固定发布资源版本和摘要。提示词、阶段说明和工具配置的变更同样产生新资源版本。业务需求可以按所选 SOP 的规则编辑和修订，正式审查、PR 和发布绑定对应候选版本。

脚本、测试方法和任务细节可以在阶段说明与 Skills 中更新，并交给已授权沙箱执行。需要新的认证、外部系统副作用或验证语义时，增加一次可复用能力适配器，再供多条声明式 SOP 使用。

### 内置统一管理

四类预置 SOP 由 LoopFactory 同一个发布源维护，通过构建/安装流程校验并提供默认资源，统一进入平台资源目录与版本管理。核心仍按单个 Native 插件发布，SOP 文件作为声明资源分发。团队可复制内置版本形成自己的 key 和版本线。升级内置模板后，项目选择何时采用新版本，运行记录继续引用其原版本。

现有本地审查、本地包交付和 Software Delivery 先进入同一目录，再逐项提取其可复用能力。它们已有的接受、权限和交付约定通过显式完成契约表达。

## 4 平台工具与总 Assistant 配置

以下通用工具由 Xpert Platform 提供，LoopFactory 通过总 Assistant 的工具配置启用。名称为拟定值，具体接口在实现时进入平台类型契约；已有工具可满足职责时直接复用其名称与实现。

| 工具 | 输入与结果 | 写入范围 |
| --- | --- | --- |
| `project_pipeline_catalog` | 当前项目、筛选条件。返回已安装模板版本、适用性、依赖与可用操作 | 只读 |
| `project_pipeline_capabilities` | 当前可信项目作用域。返回可用节点类型、适配器 ref、输入输出 schema、效果、重试语义、可配置角色/Runtime 和资源引用 | 只读，过滤秘密与无权访问资源 |
| 现有 workarea 文件工具 | 创建、读取、编辑 DSL、阶段说明与 Skill 文件；可从内置包复制起步 | 当前获准 workarea 的普通文件 |
| `project_pipeline_validate`（可选） | 指定 workarea 相对目录。返回内容摘要、路径级错误、缺依赖、配置检查结果及流程预览 | 静态校验，供编辑时提前反馈 |
| `project_pipeline_publish` | workarea 相对目录、requestId 和可选 expectedDigest。服务端固定文件快照并执行完整校验，返回不可变资源引用、摘要及发布状态 | 调用者获准的发布范围，复用资源导入与存储 |
| `project_pipeline_configure` | 发布引用、角色/Runtime 选择、参数、预算与幂等 requestId。返回 bindingId、revision、definitionDigest | 复用宿主保存项目绑定 |
| 既有 `project_start_pipeline` 与结果查询工具 | bindingId、业务 context、启动 requestId。返回真实运行回执 | 按现有执行权限启动并跟踪 |

发现结果应带宿主、依赖与版本信息。模型只能选目录实际返回的稳定引用。生成的配置出现未知引用时，校验明确返回缺项。现有 `Catalog.configure` 适合绑定已注册模板，完整配置命令适合经过验证的定义保存。新增工具不会直接写 Pipeline 数据库。

LoopFactory 总 Assistant 的配置包括以下内容。

- **工具能力：** 配置平台的 workarea 文件工具、目录/能力发现、可选校验、发布、项目配置、启动与结果查询工具。
- **Coding 规划指导：** 配置 Skill/提示词，说明如何选择和组合开发、验证、独立审查、人工审批与交付阶段，以及所需文件与证据。
- **模板与能力引用：** 配置内置 Coding 模板来源及项目适用条件，运行时查询实际已安装适配器、Assistant 和 Runtime。新增自定义 SOP 通过平台目录发现。
- **调用作用域：** 使用平台提供的可信用户、项目与 workarea 上下文。启用工具不授予额外发布或项目管理权限。

这些配置让 Assistant 自主规划 Coding SOP；调用顺序由任务和工具结果决定。平台负责执行工具及保存回执，LoopFactory 维护领域内容和能力贡献。

参考交互为“发现 → 生成草稿 → 校验与修正 → 发布与绑定 → 按用户授权启动”。Assistant 根据工具结果自主决定调用次序和是否需要补充信息。写入工具在提交时重新验证草稿和当前权限，使过期的校验结果无法越过新约束。

用户只要求设计时交付草稿。用户要求配置并运行、且现有权限允许时连续完成。项目中的正式人工审批仍由对应人员操作。未来后台自主配置需要明确的作用域委托，当前项目角色为 `assistant` 的身份无法保存配置。

## 5 配置写入与版本恢复

workarea 普通文件保存可编辑草稿，Agent Plugin 受管存储保存发布快照，已有 Pipeline 表保管 Definition、Binding 和运行。资源解析应保留引用的历史版本，停用模板停止新的选用，历史结果继续可读。确需禁止继续运行的依赖撤销，应显示原因并按原生任务控制处理。

保存链路包含几个可分别核对的提交点。

1. 从获准 workarea 读取完整文件集合到服务端临时快照，对该快照执行格式、文件路径、数据流和能力校验，并计算完整包摘要。
2. 在获准范围导入并发布该摘要对应资源，返回版本化引用。
3. 配置工具固定发布引用，校验角色、Runtime 和预算，再调用宿主配置接口。
4. 启动工具固定 bindingId 和业务 context，走原会话发起路径，保留 P8 的来源与结果回送。

每一步复用或补齐 requestId 与回执查询。同请求同内容返回原回执，同请求不同摘要返回冲突。发布成功但绑定失败时，回读原发布引用并继续绑定。绑定成功但启动回执丢失时，检查原启动请求对应运行。跨资源发布和项目配置的流程使用可恢复回执，不宣称单一数据库事务能覆盖全部步骤。

### workarea 发布的具体边界

建议每个待发布文件包使用独立目录，例如 `sops/backend-delivery/`，目录中保留 `plugin.json` 及其引用的 Pipeline、form、模板、Skill 和说明文件。目录路径相对于当前 workarea。服务端通过可信运行上下文解析 Volume 与权限，再读取文件。沙箱中的 `/workspace/...` 路径不能直接传给 API 进程的文件系统读取。

可以只用一次发布调用完成“读取 → 快照 → 校验 → 入库并启用资源”。`validate` 是编辑体验的可选工具，发布调用始终自行校验。拟定调用如下，尚待实现。

```json
{
  "directory": "sops/backend-delivery",
  "requestId": "00000000-0000-4000-8000-000000000001"
}
```

发布成功应返回包/模板的稳定引用、版本、digest、发布范围，以及明确的 `published` 状态。若包含多个组件，应返回逐组件状态和诊断。项目绑定与启动使用后续的明确工具调用，Assistant 可在一次获准任务中顺序完成。

以下问题需要在实现中处理。

- **编辑期间发生发布。** 校验、摘要计算和系统导入都基于同一份临时快照。读取时检测文件集合或内容变化并返回冲突，提示稍后重试。提供 `expectedDigest` 时与快照内容比较，防止发布的内容偏离用户已查看的版本。workarea 文件 API 的单次读取不提供整目录事务快照，目录一致性采集需要实现并验证。
- **包的文件边界。** 发布独立包目录，并检查全部声明引用、路径包含关系、文件数和大小。缺少引用文件或越界符号链接应阻止目标 SOP 发布。凭据通过系统连接引用，避免把 workarea 内其他项目文件或认证材料一并打包。
- **导入成功与组件可用性。** 现有包解析器可能保留 diagnostics 并继续导入。新工具必须验证所请求 SOP、模板、Skill 及依赖的有效性，明确报告失败和部分提交。资源发布成功与具体项目的模型/Runtime 就绪分别返回。
- **版本与并发。** 后续编辑保留在草稿目录，再次发布生成明确的新版本。同一模板版本不同内容必须冲突。相同 requestId、相同快照回读原回执；同请求不同内容拒绝。重试结果未知时先查询发布记录。
- **权限与可见范围。** 文件编辑权限和系统资源发布权限分别检查。当前导入服务使用资源管理权限，Agent Plugin 绑定采用作用域可见性；若希望只有单一 Project 可见，需要在资源契约中明确支持，不能把目录位置直接当成发布权限或可见范围。
- **已有 DSL 支持范围。** workarea 入口复用相同解析器。当前 release-video 的顺序图限制、项目类型约束、正式接受条件仍按原协议检查。更灵活的 Pipeline 模板组件按第 7 节扩展。

内置模板也可以先复制到 workarea，查看和修改后发布为自定义模板。新模板应保留来源引用，并使用自定义身份和版本。回滚通过重新选择已发布旧版本完成。

实现复用依据见 [workarea 路径映射](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/shared/volume/work-area.ts)、[Workspace 文件接口](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/plugin-sdk/src/lib/runtime/capabilities/workspace-files.ts)、[Agent Plugin 导入服务](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin.service.ts)、[受管包完整性检查](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin-storage-error.ts)。平台发布工具在可信调用作用域内，通过平台内部依赖注入复用这些服务。LoopFactory 通过 Assistant 配置使用该工具，保持现有公开扩展边界。平台内部复用本身不需要新增对外 SDK 发布接口。

## 6 通用阶段的完成与路由

当前两个可复用来源具有不同完成语义。

| 来源 | 实际完成条件 | 使用方式 |
| --- | --- | --- |
| `platform.file-stage-*` | 正式任务接受、精确 Artifact 版本、规定文件，按配置要求独立执行评审 | 保留原语义，可用于满足这些前提的文件应用 |
| LoopFactory 文件交付 | 固定需求/候选、文件摘要、独立验证和 Code Review 报告，交付为 `agent-report-only` | 提取通用文件阶段能力时保留完整证据链，并在声明中显示这一完成方式 |

第一批灵活 SOP 应验证 LoopFactory 文件阶段能够由任意合法 node key、角色槽位与文件契约驱动。目前 Case/绑定、候选文件类型和角色列表仍含 package-local 约定，须先提取实际共用部分。仅把图转成 JSON 不足以支持任意新流程。

声明中的结果分支只能引用已注册的、可校验的结果 schema 与路由策略。例如验证 Agent 根据真实测试选择 `pass`、`rework`、`needs_input`，通用路由按该封存结果选择边。对返回文本的模糊匹配不能作为推进依据。PR 和发布前的候选身份、当前授权、远端提交核对由对应可复用适配器执行。

包内数据不能注册新的服务器处理器。首次增加新操作语义时需要实现适配器，后续增加同类 SOP 只编辑文件即可。并行节点的输入必须来自有效的共同候选，汇合检查其依赖输出。新需求修订按既有 Round 语义处理。

## 7 需要补齐的平台能力

具体模块、数据影响、逐步验收和实施依赖见 [Xpert Platform 改动与实施顺序](2026-12-09-platform-pipeline-authoring.md)。

现有平台服务与 SDK 已有 Pipeline 的查询、校验、保存与执行能力。通用工具在 Xpert Platform 内实现并复用这些服务，LoopFactory 是配置和使用这些工具的领域消费者。按已找到的具体缺口，建议把以下内容作为一个独立平台补充方案评审。

| 项目 | 具体缺口 | 建议改动与影响 |
| --- | --- | --- |
| 声明式 Pipeline 模板资源 | `projectApps` 绑定新应用和项目类型，导入器只接受顺序 file-stage 图 | 新增版本化 Pipeline 模板组件，复用 Agent Plugin 包存储、作用域、版本保留与目录汇聚。允许针对既有项目声明模板，维护旧 Project App 协议 |
| 规划所需能力发现 | Pipeline 目录提供模板、助手及 Runtime，但未完整提供声明作者需要的适配器输入输出和能力范围 | 平台提供经过权限过滤的发现工具，优先扩展已有 Catalog 返回值，含真实运行适配器可用性。LoopFactory 总 Assistant 与其他领域 Assistant 使用相同契约 |
| 文件包校验与发布 | 人操作的 ZIP/Git 导入与绑定 API 已有，仍缺从可信 workarea 固定快照并通过 Assistant 工具发布的完整链路 | 平台工具复用内部导入/版本化资源服务，补齐一致性快照、完整组件校验、内容摘要、幂等回执和查询。LoopFactory 只配置工具和编写指导 |
| Assistant 工具接入 | 已有配置命令可保存 Definition/Binding，需明确工具暴露方式与调用上下文 | 平台统一提供资源发布、项目绑定及执行工具入口，并在提交时检查实际调用者权限。LoopFactory 总 Assistant 声明所需工具依赖 |
| 版本化阶段资源解析 | 固定 file-stage 依赖 `agentProjectApp` 引用和其项目类型，不能直接替换为任意项目模板资源 | 新组件增加明确资源引用解析，校验包版本、节点声明与读取权限。具体 Coding 判断留给 LoopFactory 能力适配器 |

新增身份委托仅在真实运行发现缺口时提出。当前交互式工具可在获准用户作用域调用配置接口，必须核验宿主实际上下文。自主 Assistant 身份管理项目当前受到限制，应如实返回权限结果。

上述平台修改需按仓库 AGENTS 的要求另行批准具体变更及影响。本方案把缺口与消费者列出供评审，LoopFactory 的总 Assistant 配置、Coding 编写指导、模板资源和已有能力组合可以先准备。平台实施应使用独立 worktree。只有后续出现平台工具无法覆盖的明确外部调用方需求时，再评估新增公开 SDK 接口。

## 8 内置 SOP 与交付阶段

| 内置 SOP | 专属业务内容 | 可组合交付阶段 |
| --- | --- | --- |
| 后端交付 | 需求与接口、实现、独立测试和审查 | 本地源码/包、PR、获准的发布目标 |
| 前端交付 | 页面与交互、预览、视觉/无障碍检查、人工预览 | 预览、源码/包、PR |
| 缺陷修复 | 复现、根因、修复前后回归、审查 | 补丁/包、PR |
| 产品方案 | 需求、方案、独立评审、人工定稿 | 文档或后续开发输入 |

PR、CI 等待和交付汇总作为可复用阶段。`feature-pr` 可以保留为“开发交付至 PR”的命名预设，复用同一套阶段能力。独立审查与本地包等已有场景也在统一目录展示。发布流程若有独立目标和授权，可组合为单独 SOP。Claude 与各执行环境通过 Runtime 目录被角色选用。

## 9 实施批次与验收

| 批次 | 分工与交付 | 验收标准 |
| --- | --- | --- |
| A | 平台：统一声明格式、资源目录与动态发现；LoopFactory：内置 Coding 模板资源 | 一个内置流程从文件读取，保持原定义摘要或显式新版本。增加模板不再改工具枚举。所有绑定和历史查询仍通过宿主 |
| B | 平台：发现、workarea 文件访问与可选校验工具；LoopFactory：总 Assistant 工具配置、Coding 规划 Skill/提示词 | 用户用自然语言描述一个此前不存在的流程，Assistant 生成原生配置、阶段说明并修复结构错误。输出预览与路径级错误，保存草稿 |
| C | 平台：workarea 快照发布与项目配置工具，打通版本引用；LoopFactory：接入总 Assistant | 一条新文件 SOP 从 Assistant 编辑到平台目录出现、项目保存绑定全程可完成。内容版本一致，重试不创建重复绑定，跨项目和越权引用被拒绝 |
| D | LoopFactory：可复用 Coding 文件阶段和首条真实自定义 SOP；平台：版本化资源解析与原生执行 | 只新增声明与说明文件即可运行“实现 → 并行验证/审查 → 人工审批 → 本地交付”。自定义节点名和角色槽位均有效。重启后观察原执行，旧版本可追溯 |
| E | LoopFactory：后端/前端/缺陷/方案预设及 PR/CI 交付能力，统一使用平台目录 | 新预设共用已安装适配器。验证真实 Git/CI、同 PR 返工、旧候选失效与远端回执恢复 |

B 中的 LoopFactory 配置与指导可与平台方案评审并行准备，工具联调依赖平台实现。C 与 D 共同完成声明式 SOP 的端到端能力。工程 CI 修复仍可独立推进。

架构验收还应选用另一领域的文件模板，通过同一套平台工具完成校验、发布与绑定。停用 LoopFactory 后，平台通用工具仍可用，Coding 模板则按实际依赖返回不可用原因。这证明平台资源管理保持领域通用。

关键验收还包括未知适配器、文件引用越界、同版本不同内容、草稿校验后被修改、缺依赖、撤权、停用来源、发布部分成功、运行中升级、模型尝试绕过人工关口，以及生成流程中某个角色的 Runtime 不满足完成条件。验收样例应采用此前从未写入代码的新流程，证明新增 SOP 的实际工作落在声明文件。

## 10 调研基线

2026-12-09 核对本地 `xpert-plugins` 的 `571cc526` 与 release-video 2.4.0，相关目录无未提交修改。Xpert 主工作区为 `de2c261b8`，同时核对本地 P8 worktree 的相关源码。Agent Project schema、解析器、顺序约束、证据服务及 SDK Pipeline capability 在两处一致。P8 worktree 的配置/启动服务另外包含应用默认绑定与原聊天来源接线，两处均保留配置权限、不可变定义及绑定检查。

本次为源码调研和方案设计。新声明资源、工具与通用阶段尚待实现和运行验收。方案影响的旧推进建议见[先前实施顺序](2026-12-09-implementation-sequence.md)，具体缺口清单见[后续工作](2026-12-09-remaining-work.md)。
