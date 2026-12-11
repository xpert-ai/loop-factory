# SOP 编写与版本管理

[English](../en/sop-authoring.md) · [功能索引](index.md)

LoopFactory 总 Assistant 可在选定项目中规划 SOP、编辑 workarea 文件，并调用 Xpert Platform 的 `pipeline-authoring` 工具校验、发布和配置流水线。平台负责声明资源、权限、不可变版本和调度；LoopFactory 提供 Coding 能力与规划指导。

## 使用方式

1. 在总 Assistant 对话中选择有管理权限的 Coding 项目。未选择项目时，可查询目录；编写与执行需要明确项目。
2. 描述目标、输入输出、审核要求与交付范围。Assistant 从实际目录发现模板、适配器及可用 Assistant/Runtime，再选择复用或编写文件包。
3. 声明使用 Agent Plugins 扩展版本 4 的 `pipelineTemplates`。在项目文件中编辑 `plugin.json`、SOP 声明、native pipeline、form 以及阶段说明；自定义副本使用自己的包名。
4. 发布生成固定内容的版本与持久回执。配置选择具体版本及表单字段，启动是独立操作。未知发布结果先查询原请求；不因丢失响应重复发布或执行。
5. 在平台 **插件 → Agent 插件 → 流水线模板** 中查看来源、版本、依赖、可见项目、文件和差异，也可复制完整包、校验、发布、查询回执及停用来源。
6. 在项目 Pipeline 配置中包含历史文件版本，选择旧版创建新绑定。旧运行及证据保留原引用。

## 接入与权限

总 Assistant 模板版本为 `9`，manifest 为 `9.0.0`。它配置上下文压缩、待办、LoopFactory 目录、账号管理以及平台 `SandboxFile`、`pipeline-authoring`、`project-tasks` middleware。工具由模型根据实际观察选择，没有代码固定调用顺序。已有 Assistant 需要通过平台模板同步并发布；仅更新插件不会自动改写已安装 Assistant。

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
