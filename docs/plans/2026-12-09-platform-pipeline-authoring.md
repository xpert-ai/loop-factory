# Xpert Platform 声明式 Pipeline 改动与实施顺序

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

[English](2026-12-09-platform-pipeline-authoring-en.md) · [整体方案](2026-12-09-declarative-sop-authoring.md) · [平台改造清单](platform-change-review.md)

P9-DECLARATIVE 0.1，第 1–7 步与 LoopFactory 总 Assistant 接入已于 2026-12-09 获批并完成代码实现。Xpert Platform 提供声明资源的发现、校验、workarea 发布、项目配置和执行工具。LoopFactory 配置总 Assistant 使用这些能力，并维护 Coding 模板、规划指导及领域适配器。

按“共享契约 → 解析与目录 → 能力发现与校验 → workarea 发布 → 版本绑定与执行 → Assistant 工具 → 统一管理界面”实施。前六步形成可实际使用的闭环，第七步完善人工管理体验。每步包含对应验收。实现位于 Xpert 的 `codex/pipeline-authoring` worktree，基线为已包含 P8 的 `3d15ec60e8be`。功能说明维护在 Xpert 的 `docs/zh-Hans/guides/project-pipelines/declarative-authoring.mdx` 及英文对应页；[验收记录](../acceptance/p9-declarative-20261209.md)区分自动化、真实 Assistant 联调和剩余项。第 7 步及总 Assistant 接入另见[接入验收记录](../acceptance/p9-step7-20261209.md)。

## 1 已有能力与本次增量

| 现有能力 | 本次增量 |
| --- | --- |
| 原生 Pipeline DAG、fork/join/router/external_wait、Definition/Binding、Invocation | 增加文件模板的加载、资源引用及工具入口，复用调度与执行 |
| Agent Plugin ZIP/Git 导入、包摘要、版本引用、安装和清理 | 新增 workarea 来源、可靠快照发布、请求回执及 Pipeline 模板组件 |
| Pipeline 贡献描述已有 operation 输入输出引用、effects、idempotency、retry | 从真实作用域内的注册信息提供作者可读的发现结果，补充确实缺失的声明参数说明 |
| Catalog.configure、Commands.configure、project_start_pipeline | 接入新的模板来源，暴露配置工具，复用现有启动入口与 P8 原会话回传 |
| workarea 与 Volume 文件访问 | 解析可信当前目录，采集完整包并固定发布内容 |

平台统一管理模板和版本。Coding 候选、独立 Code Review、Git/PR、CI 和业务验收仍由 LoopFactory 提供。

## 2 分步改动

### 第一步 共享声明契约

**改动位置：** `packages/contracts/src/agent-plugin.ts`、`packages/contracts/src/ai/project-pipeline/`；新增 `packages/contracts/src/agent-plugin-pipeline.ts`。

- 在 Xpert 扩展 schema 版本 4 中增加字段 `extensions.xpertai.pipelineTemplates`，资源组件增加 `pipeline_template`。
- 模板描述包含 key/version、标题、适用项目类型、Pipeline/form 路径、阶段资源映射及能力依赖。继续使用原生 Pipeline DSL，不重复定义图结构。
- 定义精确资源引用：安装引用、资源版本、包 digest、组件 key。定义发布请求、逐组件诊断、回执、版本冲突和缺依赖结果。
- 明确模板身份的命名空间与来源所有权。同一模板版本的不可变内容包括 DSL 和所引用的阶段说明、Skill、角色模板；分别记录包摘要和模板内容摘要，不能只比较图定义。
- 首批使用现有资源发布范围及权限。发布范围与绑定目标项目分别表达；workarea 目录不是可见性设置。

**验收：** JSON/YAML 声明能解析；缺少引用、重复 key、未知字段等返回准确路径；旧 schema 1/2/3 文件包仍通过原有规则。

### 第二步 包解析与模板目录

**改动位置：** `agent-plugin/packages/agent-plugin-parser.ts`、包 manifest schema、`agent-plugin/catalog/`、`agent-plugin/projects/queries/`；新增 `agent-plugin/pipeline-templates/` 子目录；扩展 `pipeline/configuration/pipeline-catalog.service.ts`。

- 新组件解析 Pipeline/form、阶段说明和依赖，保留逐组件诊断；通过平台内部查询供目录读取。
- 模板可应用于已有项目类型，同一项目可选择多个 SOP，无需为每个 SOP 创建 Project App。
- 原生贡献、现有 Project App 和新文件模板汇聚到同一目录，返回来源、版本、适用性、依赖与停用状态。保留旧版本精确查询。
- 内置与自定义模板走同一目录契约。数据包只引用已安装能力，不能注册或覆盖服务端处理器。
- 新模板要求平台执行权威，受管安装身份由宿主填入；导入和发布不启动流程，触发器配置按既有独立授权检查。
- 旧 `projectApps` 保留原有顺序 file-stage 规则；新模板组件使用原生图校验与真实适配器契约。

**验收：** 一个既有项目发现两种文件 SOP；增加模板无需修改枚举；旧 release-video 包和原生贡献仍可发现。

### 第三步 能力发现与完整校验

**改动位置：** `pipeline/configuration/`、`contracts/src/ai/project-pipeline/catalog.schema.ts` 与现有校验函数；复用 `ProjectPipelineContributionRegistry` 和各运行适配器 registry。

- 提供当前项目/调用者可用的节点类型、稳定 adapter ref、输入输出 schemaRef、效果、幂等与重试语义、角色/Runtime 选择及实际安装状态。
- 现有 schema descriptor 主要提供 ref，不能把它等同于完整 JSON Schema。对模板编写实际需要的参数，补充可序列化的 schema/说明，并保留现有运行解析器作为最终验证者。
- 统一校验包路径、资源引用、图结构、端口兼容、角色绑定、适配器依赖与表单限制。返回 `code + path + ref`，供 Assistant 修正文件。
- 区分声明合法、依赖可用和运行环境就绪；静态校验不得调用有副作用的适配器。配置与启动时继续检查当前权限及真实执行器。
- 可选 validate 工具和正式 publish 共用校验服务，publish 必须自行校验其最终快照。

**验收：** 未知能力、错误端口、缺失 Runtime 和非法图得到不同诊断；并行图在适配器契约匹配时通过；发现与校验不启动工作。

### 第四步 workarea 快照发布与持久回执

**改动位置：** `shared/volume/work-area.ts` 及现有文件授权入口；新增 `agent-plugin/publication/`；复用 `AgentPluginService.importStagedDirectory`、包存储与启用服务；扩展 `agent-plugin/persistence/`。

- 工具接收相对目录、requestId 和可选 expectedDigest。用户、组织、项目、Assistant、Volume 均来自可信上下文。
- 通过授权文件接口采集完整包，生成固定临时快照和文件清单；检查包含关系、符号链接、数量、大小及全部声明引用。复查采集期间的变化，发生冲突则返回可修正结果。校验、摘要和导入使用同一快照；不能把逐文件读取描述成 Volume 原子快照。
- source 增加 `workarea` 来源，记录受限的来源引用与摘要；保存位置由平台配置决定，回执不暴露服务器绝对路径。
- 增加按作用域/requestId 保存的持久发布回执。新增平台表 `agent_plugin_publication`，记录发起者、请求/内容摘要、处理阶段、包/模板引用及结果；对作用域/requestId 设置唯一约束。复用已有包表和资源绑定表。
- 相同请求相同内容返回原结果；相同请求不同内容冲突。包导入与发布结果尽可能在同一数据库提交中记录；文件快照和残留文件使用现有清理机制，保留中断后的查询与恢复路径。
- 在现有包作用域锁下检查模板版本不可变性，并在首次项目绑定前执行该检查。缺失或无效的目标组件不得返回 `published`。
- 检查文件访问、资源发布权限和目标发布范围；沿用现有 `requireResourceAdmin`。发布成功只表示资源可选用，具体项目的就绪状态单独报告。

**验收：** 从 workarea 发布现有格式文件包及新模板包；覆盖并发修改、同版本不同内容、重复请求、服务重启、提交后响应丢失和部分失败；查询能确定已经发生的提交。

### 第五步 版本资源解析与项目绑定

**改动位置：** `agent-plugin/pipeline-templates/`、`agent-plugin/installations/`、`agent-plugin/maintenance/`、`pipeline-catalog.service.ts`、`pipeline-managed-start.service.ts`；现有 `project-runtime.service.ts`、`project-runtime.schema.ts`、`project-stage.adapters.ts` 和 `project-evidence.service.ts` 的资源读取与核验入口。

- 配置工具按发布回执中的精确模板引用选择来源，通过现有配置命令保存 Definition/Binding；不按“最新版本”重解旧绑定。
- 平台填入受管资源引用，校验项目适用性、实际 Assistant/Runtime、角色与预算。引用不能由模型伪造为其他包或其他项目。
- 执行阶段按固定版本/node key 读取说明和资源，核对完整性、作用域与实际操作身份。文件完成、业务接受和人工审批仍由对应适配器判断。
- 对复用 file-stage 的新模板，增加显式资源来源类型，分别解析 Project App 与 Pipeline 模板。旧来源保留 application/projectType 身份检查，新来源检查模板适用性和节点声明；阶段准备与证据读取使用同一固定引用。
- 通用版本资源解析由平台内部提供。LoopFactory 适配器需要资源内容时，优先通过已有任务输入/受限文件引用交付；仅在实际接线证明确有缺口时扩展公开执行上下文。
- 复用现有 `retainReference`，补齐新模板来源的版本保留、精确查询、停用和清理覆盖。运行中的旧版本不会因发布新版被删除或替换。
- 复用 P8 的原会话启动与结果路径。核对其分支集成基线，避免覆盖尚未合入主工作区的实现。

**验收：** 发布 v1、绑定并运行，再发布 v2；原运行仍读取 v1 文件，新绑定明确选择 v2。配置重试返回原结果，停用/撤权返回具体原因，旧 Project App 继续按原契约运行。

**能力边界：** 新组件允许原生并行图，不代表现有 file-stage 自动支持任意输入结构。其固定 `previous` 输入和正式任务接受语义继续有效。任意 Coding 节点、并行候选与审查证据的适配由 LoopFactory 完成；平台用已有合法适配器组合验证通用运行链路。

### 第六步 可配置的 Assistant 工具能力

**改动位置：** 在 `xpert-project/plugins/` 增加通用 `pipeline-authoring` middleware，注册到现有 middleware 配置机制；复用 `project-tasks/tools/pipeline.ts` 与 P8 结果工具。

| 已实现工具 | 职责 |
| --- | --- |
| `project_pipeline_catalog` | 查询可用模板和精确版本；提供声明文件读取/导出入口，便于复制到 workarea |
| `project_pipeline_capabilities` | 查询实际可组合的能力与约束 |
| `project_pipeline_validate` | 可选草稿校验 |
| `project_pipeline_publish` | 调用平台通用包发布服务，返回不可变资源回执 |
| `project_pipeline_publication` | 根据 requestId 查询发布状态与恢复依据 |
| `project_pipeline_configure` | 固定模板版本，配置项目绑定并返回现有绑定回执 |
| 既有 `project_start_pipeline` 与结果工具 | 启动并读取结果，保留原会话回传 |

middleware 可在 Assistant 模板中配置；LoopFactory 声明依赖即可使用。现有 workarea 文件工具负责编辑。平台内部通过普通依赖注入或所属领域的类型化 CQRS 调用服务。工具暴露本身不需要新增对外 SDK Capability。

权限在服务执行时检查。工具选中不等于获得发布权或项目管理权。可恢复错误返回结构化结果，包含是否提交、回执和下一步信息，Assistant 自主决定修正或查询；middleware 不硬编码规划调用顺序。

**验收：** 总 Assistant 从自然语言请求生成文件，经校验、发布、配置和启动得到真实运行回执；另一领域 Assistant 可使用同一 middleware，平台代码无需 Coding 分支。

### 第七步 统一管理界面

**改动位置：** `apps/cloud/src/app/features/setting/plugins/agent-plugins/` 和现有 Project Pipeline 配置界面及客户端服务。

- 复用平台目录，显示内置/自定义来源、版本、依赖、状态和使用项目。
- 提供复制到 workarea、查看文件、版本差异、发布结果、选择版本绑定、停用等入口；操作复用前六步的服务及权限。
- “回滚”明确选择旧版并新建项目配置，不改变已运行实例的版本。原始内置资源更新仍由发布源维护。
- 同步中英文文档，区分资源发布状态与项目执行就绪状态。

**验收：** UI 与工具看到相同版本、状态及权限结果；停用和新版本选择不改写历史绑定。

## 3 实施依赖与交付节点

| 顺序 | 依赖 | 完成后可使用的能力 |
| --- | --- | --- |
| 1 → 2 | 先确定资源契约，再接入解析与目录 | 文件 SOP 可被平台识别 |
| 3 | 依赖 1/2；现有 registry 发现部分可提前准备 | Assistant 可知道如何合法组合能力 |
| 4 | 依赖 2/3；workarea 采集可提前准备 | workarea 文件成为可查询、可恢复的发布资源 |
| 5 | 依赖 2/4；解析与配置接线可并行开发 | 发布资源能绑定并通过原生 Pipeline 实际运行 |
| 6 | 工具壳可从 1 开始；端到端验收依赖 3/4/5 | LoopFactory 配置总 Assistant 后可自主完成闭环 |
| 7 | 依赖稳定的目录与写入服务 | 完整的人工管理入口 |

首个发布链路验收可使用已有 release-video 格式；完整扩展验收必须增加适用于既有项目的新模板，并验证原生并行节点。两者分别证明旧文件协议兼容和新模板扩展能力。

## 4 首批范围与后续项

第 1–6 步实现：新声明组件、目录/校验、workarea 发布及回执、资源版本保留、项目绑定和工具 middleware。第 7 步现已补齐 Cloud 统一管理、完整包复制、文件差异及项目历史版本配置；Desktop 既有目录补齐新组件类型的多语言名称。保留原生 Pipeline/Invocation、现有资源存储和权限边界。新增持久数据主要是发布回执；模板内容继续存入包 descriptor 和受管文件，Definition/Binding 继续使用现有表。

普通成员的资源发布权限、仅单一项目可见的包、无人值守后台 Assistant 委托属于后续明确的权限产品项。当前资源发布要求管理员，项目配置要求管理权限且拒绝项目 `assistant` 角色；交互式工具使用真实获准用户上下文。首批不会通过启用 middleware 放宽这些限制。

发布启用前验证旧文件包、Native 贡献、已有项目绑定和 P8 回传。工具可单独停用；一旦新版本已被运行引用，应保留其解析与读取支持，不能简单回退到不认识新组件的服务器版本。

本项登记为 P9，用户于 2026-12-09 明确批准“先按顺序实施第 1–6 步，并完成测试验收”。随后用户批准继续第 7 步并完成总 Assistant 接入。功能边界、部署事实和验收结果分别见[第 1–6 步记录](../acceptance/p9-declarative-20261209.md)与[第 7 步记录](../acceptance/p9-step7-20261209.md)。

## 5 源码依据

2026-12-09 核对本地 Xpert `de2c261b8`，并参考现有 P8 worktree 的会话启动接线。这是方案编写时的历史依据；实施改用 `3d15ec60e8be`，新目录、工具及回执表已落地。

- [Agent Plugin 契约](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/contracts/src/agent-plugin.ts)、[Pipeline 能力描述](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/contracts/src/ai/project-pipeline/catalog.schema.ts)：当前组件与 descriptor 范围。
- [包解析](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin-parser.ts)、[Project App 解析](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-app-parser.ts)：组件装配与顺序 file-stage 限制。
- [目录与项目配置](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/pipeline/configuration/pipeline-catalog.service.ts)：现有贡献汇聚、管理权限、配置和版本保留调用。
- [文件路径映射](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/shared/volume/work-area.ts)、[导入服务](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin.service.ts)：可信路径和现有资源发布权限。
- [包持久化实体](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/persistence/agent-plugin.entity.ts)、[现有更新回执](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/maintenance/agent-plugin-update.store.ts)：现有 source 仅 git/zip，更新回执按作用域保存当前进度，不能直接充当多请求发布记录。
- [阶段资源运行时](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-runtime.service.ts)、[版本保留](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/commands/handlers/retain-project-app.handler.ts)、[引用清理保护](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/maintenance/package-references.ts)：精确版本和历史保留的复用基础。
- [启动工具](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/plugins/project-tasks/tools/pipeline.ts)、[middleware 注册模式](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/plugins/project-tasks/project-tasks.middleware.ts)：平台工具接入基础。

可选领域迁移：仅在需要让 Assistant 改编既有流程时，把相应 Coding SOP 从代码贡献提取为可编辑文件包；需要逐个验证 subject 创建入口、固定 templateRef 限制、独立角色、Runtime 与文件交接。平台管理与总 Assistant 接入不自动完成这些领域适配。普通成员发布、项目私有包和无人值守委托继续保留为计划。

2026-12-09 新增[真实 Coding 验收](../acceptance/p9-coding-sop-20261209.md)：代码与包测试通过，文件交付/阶段收集阻塞完整 SOP。应优先补齐现有 Runtime 的交付衔接，不把既有 SOP 文件化作为该验证的前置任务。
