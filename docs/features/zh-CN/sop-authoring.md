# SOP 编写与版本管理

[English](../en/sop-authoring.md) · [功能索引](index.md)

LoopFactory 总 Assistant 可在选定项目中规划 SOP、编辑 workarea 文件，并调用 Xpert Platform 的 `pipeline-authoring` 工具校验、发布和配置流水线。平台负责声明资源、权限、不可变版本和调度；LoopFactory 提供 Coding 能力与规划指导。

## 模板与项目身份

`AgentPipelineTemplate` 是从 Agent Plugin 文件包中解析出的组件，包含可移植 SOP 声明、原生 Pipeline 图声明、表单、引用文件和内容摘要。它作为插件资源发布并按不可变版本管理。

`configuration.template` 中的原生图会成为 Project Pipeline 定义。项目填写声明的 Assistant/Runtime 槽位和参数后，Xpert 生成具体的 `ProjectPipelineConfiguration` 及项目配置绑定。这个绑定负责项目配置、授权、调度和执行，与已发布的插件资源分开管理。

`AgentPipelineTemplateReference` 通过 binding ID、版本、包摘要、组件 key 和内容摘要指向精确的已发布资源。`configuration.binding.templateRef` 是版本化模板身份；资源引用和项目绑定 ID 指向不同对象，不能互换。当前 API 没有独立的 `ProjectPipelineTemplate` 类型：文件包组件使用 `AgentPipelineTemplate`，项目中的具体配置使用 `ProjectPipelineConfiguration` 或项目绑定表示。

## 使用方式

1. 在总 Assistant 对话中选择有管理权限的 Coding 项目。未选择项目时，可查询目录；编写与执行需要明确项目。
2. 描述目标、输入输出、审核要求与交付范围。Assistant 从实际目录发现模板、适配器及可用 Assistant/Runtime，再选择复用或编写文件包。
3. 声明使用 Agent Plugins 扩展版本 4 的 `pipelineTemplates`。在项目文件中编辑 `plugin.json`、SOP 声明、native pipeline、form 以及阶段说明；自定义副本使用自己的包名。

   SOP 标题与描述、Pipeline 标题、泳道、阶段和节点标签、人工审批结果标签及各工作阶段的 Markdown 路径，均可使用旧的单字符串或多语言对象。多语言对象要求 `en_US`，可选 `zh_Hans` 和 `zh_Hant`。每条路径都要指向包内实际文件，解析器将所有语言文件纳入内容摘要。运行时优先匹配请求语言。繁体中文缺失时，中文请求会优先尝试简体中文，再回退英文。其他未匹配的语言回退英文。

   `plugin.json` 的包描述只接受单字符串。`form.json` 的表单说明、助手和 Runtime 槽位的标签与说明、参数的标签与说明、选项标签均使用多语言对象。`en_US` 必填，`zh_Hans` 与 `zh_Hant` 可选，每种语言的文本长度为 1 至 200 个字符。

   单轮修复与翻译时，合并同一文件的改动，直接引用已有语言的阶段说明，只补缺失的译文。人工审批节点翻译结果标签，无需新增工作阶段说明。保留机器标识、端口、结果代码、交付文件名和审批规则。校验后逐项核对三语文本与文件引用，避免将语言回退误判为翻译完成。

   Skill 指导助手从校验预览或源文件中读取目标 SOP 的 `stages.*.instructions`，只翻译工作节点实际引用的说明，并复用已有语言文件。除非用户另有要求，未被引用的 README、独立审批说明等文档保持原样。完成后核对每份新增译文是否由对应的工作节点引用。

   例如，需求到 PR 的流程图包含 7 个阶段，其中 6 个工作节点引用了说明文件。人工审批节点的标题和结果标签在 `pipeline.json` 中翻译。若没有工作节点引用审批说明，补充两种语言只需新增 12 份阶段译文。
4. 发布生成固定内容的版本与持久回执。配置选择具体版本及表单字段，启动是独立操作。未知发布结果先查询原请求；不因丢失响应重复发布或执行。
5. 在平台 **插件 → Agent 插件 → 流水线模板** 中查看来源、版本、依赖、可见项目、文件和差异，也可复制完整包、校验、发布、查询回执及停用来源。
6. 在项目 Pipeline 配置中包含历史文件版本，选择旧版创建新绑定。旧运行及证据保留原引用。

## 标准 SOP 文件包

[标准包](../../../packages/loopfactory/sops/README.md) 提供两个三语组件。它们由总 Assistant 使用通用 SOP Tools 生成初稿，经工程校对后由 Xpert 解析与调度。

| 模板 | 使用场景 | 验收依据 |
| --- | --- | --- |
| `feature-pr@1.1.0` | 实现明确的需求 | 需求和验收用例、固定候选、独立验证及审查 |
| [bugfix@1.0.0](../../../packages/loopfactory/sops/bugfix/README.md) | 修复可复现的缺陷 | 先在原始基线复现，定位根因后做最小修复，再独立重跑同一用例、检查相关回归并审查 |

缺陷未能稳定复现时，记录 `needs_information` 并请求补充，保留诊断且不接受当前阶段。报告中的状态不会直接驱动路由。独立验证要同时证明同一测试在原始基线上因报告的缺陷失败、在封存候选上通过。空回归集、跳过用例、摘要不一致都应停止。

两个流程均由项目 owner 或 manager 对本次固定候选进行人工决定。批准后才可进入 PR 阶段，退回则等待新需求版本，取消则终止。提交交付回执前须核实获批 head 上的所有必需 CI 检查。声明校验不验证实际复现、远端权限或 CI 结果。

### 导入与改编

1. 运行 `corepack pnpm pack:plugins`。在 **插件 → Agent 插件** 导入 `loopfactory-standard-sops-1.1.0.zip`，或通过获准项目的工作区发布完整文件包。安装原生插件不会自动发布标准包。
2. 在 **流水线模板** 选择所需版本，复制完整包到项目新目录。包中所有路径相对 plugin.json。复制后若更换包名，同步修改每个保留组件的 `template.key`、`binding.templateRef` 和 `form.templateRef`。
3. 修改已发布内容时升级对应组件版本。PR 与交付说明由两个模板共用，修改共用内容需检查两个版本。整包校验时确认预览包含清单中的全部组件且无错误。已有项目可继续使用旧版 feature-pr。
4. 获准发布后，按精确资源引用另行绑定。为实现、验证、审查配置独立助手和实际 Runtime，启动和远端操作均需对应授权。

### 已发布旧版的验证范围

2026-12-11 本地验证：35 项入口测试、构建、类型检查和分发检查通过；ZIP 的 11 个文件与平台标准版本逐项摘要一致。总 Assistant 基于完整复制的标准包，独立发布了 `team-feature-pr-example@1.0.0`：审批收紧为 owner，审查增加 compatibility.md，原图与门禁保留。原版摘要未变，冲突复制返回 409 且未覆盖改动；重启 API 后两个版本仍在项目目录中。首次从空目录生成两次失败及后续工程校对如实保留。本次没有启动业务 Pipeline，也不代替各阶段的真实 Coding/PR/CI 验收。

## 接入与权限

总 Assistant 模板版本为 `12`，manifest 为 `12.0.0`。它配置上下文压缩、待办、LoopFactory 目录、账号管理以及平台 `SandboxFile`、`pipeline-authoring`、`project-tasks`、`skillsMiddleware` middleware。工具由模型根据实际观察选择，没有代码固定调用顺序。已有 Assistant 需要通过平台模板同步并发布；仅更新插件不会自动改写已安装 Assistant。

LoopFactory 总助手单轮最多执行 512 个图步骤。一次工具调用会占用多个步骤，调整后可为多文件修复后的校验和最终答复预留空间。此设置仅作用于该助手模板。

模板依赖会为总 Agent 安装随包提供的 [`sop-authoring` Skill](../../../packages/loopfactory/skill-packages/sop-authoring/SKILL.md)，涵盖准确来源目录、实时 DSL schema、身份一致性、文件阶段输入契约及按诊断修复。构建将它复制到安装包根 `skills/`，由 Skills 工具发现和读取，不是只在提示词里提及。用户给出现有目录时直接检查该包，不用同名目录项替代；返回 digest 和 preview 但 `valid:false` 仍然阻断。语法/类型诊断标出文件、行列与字段；输入诊断说明节点、operation、期望 schema/数量类型和实际来源。

从模板 `11` 起，总助手明确要求在检查和诊断 SOP 时读取 Skill，包括只读请求，不再仅要求“编辑前读取”。技能目录只提供元数据与路径，不是全文；启用技能或文件投影成功不能证明 Agent 已读取它。这仍是模型指导，不新增工具拦截器，也不把读取指导视为修改文件的授权。

只读验收首次未达到读取技能的标准：模板 `10` 已提供选中的 Skill 和路径，但 Agent 直接校验、查询能力，没有读取 Skill。将模板 `11` 发布为 Assistant 实例 `15` 后，在独立对话中复用用户原话及同一 `qwen3.7-plus` 选择，实际调用为 `read_skill_file` → `sandbox_list_dir` → `project_pipeline_validate`；工具返回的技能全文与当前源码一致，草稿摘要不变。这证明该只读触发案例通过，不代表自主修复已验收或所有模型每次都会遵循。

2026-12-11 本地接入：重启 API，并将验收用总 Assistant 从模板 `10` 同步发布为实例版本 `14`。宿主发现并安装 Skill 依赖，运行能力目录默认启用它，读取的文档与源码逐字节一致；模型选择和归档的上一版 Assistant 图保持不变。只读复验两个原失败草稿，内容摘要均未变化，但已能返回准确语法位置与输入期望/实际契约，并验证了中文诊断。未替用户修复草稿，也未启动业务 Pipeline；Agent 自主修复仍需新对话验收。

验证通过 36 项插件测试、插件构建/类型/分发检查、平台库构建、54 项解析/目录回归，以及独立临时 PostgreSQL 数据库中的 18 项发布测试（1 项可选外部包案例跳过）。另 7 项工具入口运行测试在本次命令临时排除 Jest 于未修改的会话控制模块触发的 TS2589 后通过；未修改仓库配置掩盖或宣称修复该测试配置问题。

总 Assistant 的 `project-tasks.tools` 配置仅暴露流水线启动及只读查询；阶段助手负责子任务派发和正式接受。阶段完成需要接受原 summary，单独接受子任务不会推进流水线。

复制使用已授权项目 Volume，保留现有编辑文件；发布及统一资源管理要求当前范围的资源管理员权限，项目配置要求管理权限。模型、账号、环境和角色绑定不会因为提供这些工具而自动更改。发布 SOP 不包含 Git push、PR、npm 发布或服务部署的授权。

## Coding 文件交付

候选目录、阶段副本和 Invocation 交付是累积要求，不能相互替代。执行提示要求逐项核对路径、字节数与哈希；阶段助手须检查指定候选与阶段文件，缺失时不得仅凭另一副本的测试成功接受。

文件阶段助手模板为 `6` / manifest `6.0.0`，包含文件工具。它接收平台下发的 summary 与必需文件，将真实 Coding 委派给支持 files 的 Runtime。Codex 将选择的原执行目录文件提交为不可变 Artifact；阶段接受前，平台验证必需文件及作用域。缺失文件不能只凭 CLI 成功报告接受。

交付收集失败时，可恢复原 Invocation 的交付，不重跑编码。恢复复用原产物版本；候选内容变化会明确报错。下一阶段收到已接受产物的文件名与 SHA-256，验证方须核对实际候选并独立运行测试。独立验证与正式 execution-review 认证分别描述，保持既有门禁。具体界限见[六步交付补充](../../plans/2026-12-10-coding-sop-delivery.md)。

平台给出的阶段路径是需要执行者创建的交接目标，不代表文件已经存在。阶段助手在委派验证前检查上一阶段任务结果与实际文件位置，并传递确认过的路径和接受哈希。项目路径以 Runtime 的项目根目录为基准，delivery 路径以本次 Invocation 的交付目录为基准；导出 Artifact 不会自动把文件复制到计划的项目路径。

## 实施边界

声明只能组合已经安装并支持相应输入/输出的能力，不能注册执行代码。原生代码型 SOP 继续在项目目录中统一发现，但没有可直接编辑的文件包。既有 Coding SOP 文件化是可选改造，仅在需要让 Assistant 改编该流程时实施；届时需逐项验证领域入口、subject 创建、角色独立性和文件契约，例如现有本地包入口仍校验固定的原生 templateRef。创建新声明 SOP 不要求先迁移既有流程。

[本地接入验收](../../acceptance/p9-step7-20261209.md)区分资源控制链路、UI 与 Coding 业务验收。terminal 图运行完成只证明编写、发布、绑定、启动与回传链路，不能代表 Coding 实现、独立测试或交付通过。既有 Coding 场景继续保留原正式接受、独立审核和人工门禁。

[源码](../../../packages/loopfactory/src/template.ts) · [平台实施计划](../../plans/2026-12-09-platform-pipeline-authoring.md)

最新[无人干预 Coding SOP 验收](../../acceptance/p9-paths-unattended-20261210.md)已通过：第七轮仅一次初始请求，总 Assistant 自主编写、发布、配置和启动新 SOP；两次 Codex 实现/独立验证，两个 summary 正式接受，10 个不可变 Artifact、17 份项目文件一致，Pipeline 完成并自动回传原会话。断网复测 50 项通过，原 npm 包离线安装后的 33 项固定测试通过。前六轮失败与轮次间修复均保留，[此前经过指导的验收](../../acceptance/p9-delivery-20261210.md)仍独立记录；不将本次独立执行称为 execution-review 认证。
