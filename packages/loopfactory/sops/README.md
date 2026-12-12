# LoopFactory standard SOP: feature-pr

LoopFactory 提供的标准、可改编 Agent Plugin 文件包；不是新的原生插件或专用调度器。

- 包：`loopfactory-standard-sops@1.0.0`
- 组件：`feature-pr@1.0.0`
- 模板：`agent-plugin:loopfactory-standard-sops:feature-pr@1.0.0`
- 项目：`@xpert-ai/plugin-loopfactory:loopfactory` / `coding`
- 声明：[sop.json](./sop.json)、[pipeline.json](./pipeline.json)、[form.json](./form.json)

## 生成与验收边界

此包由本地总 Assistant 使用 SOP Tools 生成，再经工程校对。两次从空目录生成均未通过（路径、YAML、阶段与输入契约问题，并触发原递归上限），不宣称无人干预生成成功。校对没有增加限额、修改平台、增加服务器适配器或新的调度代码。最终声明继续通过平台通用校验、发布和复制机制管理。

## 多语言文本

用户可见的 SOP 文本支持 `string | { en_US, zh_Hans?, zh_Hant? }`，同时兼容旧版单字符串。标准模板已为 Pipeline 标题、泳道、阶段、节点、人工决策结果以及阶段 Markdown 提供英文和简体中文；解析器会将每个语言文件纳入内容摘要，运行时按当前用户语言选择并在缺少首选语言时回退到 `en_US`。`key`、`ref`、节点类型、端口和 outcome code 等机器字段保持稳定。

**模板校验和可改编性不等于完整业务验收。** 真实 GitHub PR/CI 闭环尚未验收；本次没有 push、创建 PR、合并、npm 发布或部署。独立 Coding 验证不是 execution-review 协议认证。文件阶段的正式任务接受检查 Artifact 契约，不提供额外的宿主 PR/CI 自动认证。

## 安装和使用

1. 仓库运行 `corepack pnpm pack:plugins`，得到原生插件归档以及 `loopfactory-standard-sops-1.0.0.zip`。
2. 在 **插件 → Agent 插件** 导入 SOP ZIP；也可把本目录完整复制到获准项目的独立 workarea 目录，通过 SOP Tools 校验、发布。原生插件安装不会自动替管理员发布声明资源。
3. 在 **流水线模板** 中查看标准版本并配置 Coding 项目。选择五个已发布的阶段助手槽位；这些必须是能委派 Coding Runtime、读取文件并正式接受 summary 的阶段助手，不能把只读总协调入口当成阶段执行者。
4. 实现、验证和审查应分配独立角色及不同的 Coding Invocation。槽位本身不自动证明模型、Runtime、账号或职责独立性，配置和启动前须检查。
5. 默认审批规则是当前项目 `owner` / `manager`，由原生 human_gate 实施。当前表单只配置助手，没有审批人字段；更改审批规则需改编声明并发布新版本。
6. 发布、配置、启动是独立操作。启动上下文必须携带完整业务需求和下列输入，发布模板不授权远端操作。

必要输入：

- `repositoryPath`、`candidateDirectory`：已授权项目根下的相对路径；不能指向其他项目或共享宿主目录。
- `repository`、`baseRef`、`baseSha`、`headRef`：精确目标和基准，不能猜测默认仓库或分支。
- `requiredChecks`：非空的必需 CI 检查名称；没有检查不能被当成 CI 已通过。
- 原始需求、验收用例、验证命令、范围限制与允许动作。缺失时停下补充，不静默降级。

## 流程与文件契约

| 节点 | 必需的不可变交付文件 |
| --- | --- |
| define_requirements | requirements.md、request.json |
| implement | candidate.tar.gz、candidate.json、implementation-report.md、test-output.log |
| verify | verification-report.md、verification.json、verification-output.log |
| review_code | review-report.md、approval-request.json |
| human_approval | 原生正式审批回执；不是文件工作节点 |
| create_pr | pr-receipt.json、ci-report.json、pr-report.md |
| deliver_receipt | delivery-receipt.json、delivery-report.md |

六个文件阶段均由受管子任务交付 Artifact，再正式接受原 summary。`requirement` 始终来自原 document subject；`previous` 传递前序接受证据。后续文件携带原需求和候选的精确 Artifact 引用、SHA-256 与字节数，不能只传报告摘要而丢失候选。

候选源码目录、Project 阶段副本与 Invocation 交付副本是累积要求。Project 路径以项目根为基准，delivery 路径以本次交付目录为基准；必须实际创建、读取和核对，导出 Artifact 不会自动复制到计划路径。

验证、审查失败或文件缺失不能接受为成功。`approval-request.json` 只是请求：只有同一运行针对同一候选的真实 `approved` 回执才能进入 PR 阶段。`rework` 等待新 subject，`cancelled` 结束为非成功；不能走到 delivered。

PR 阶段要求现有获准凭据和真实 GitHub/CI 能力。能力或回执不可用就阻断；不能采用未声明的宿主权限或伪造成功。只允许精确授权的非强制 push 和创建/更新 PR，不自动 merge、发布或部署。所有必需 CI 必须对应获准 head，且真实 completed/success；等待、失败、缺失、未知、跳过和空检查集均不能通过。

## 复制并改编

在 **流水线模板** 选择标准版本，将**完整包**复制到项目的新目录。可给总 Assistant 这样的任务：

> 基于已复制的 feature-pr 标准 SOP 创建我的团队流程：使用新包名 team-feature-pr，组件仍为 feature-pr、版本 1.0.0；审批只允许项目 owner；代码审查额外交付 compatibility.md。同步修改相关声明和阶段说明，校验并发布，但不要配置、启动或操作远端。

新包名必须同步到 `template.key`，并使 `binding.templateRef`、`form.templateRef` 与组件版本一致。包版本在 plugin.json，组件版本在 sop.json 和 pipeline.json。后续任何阶段说明、Skill、文件或图变更都发布明确的新版本；同身份同版本不可覆盖不同内容。

修改阶段交付时同步修改 sop.json 的 files、阶段说明及前后序证据契约；新增节点同时更新 Pipeline、stages 映射和 form 槽位。优先保留现成的正式接受、独立验证和人工门禁，不把换名复制当成新权限。

使用同一套目录/能力发现、文件工具、校验、发布、项目配置和启动工具。静态校验不会执行 Coding，也不授予发布权限。发布结果未知时查询原 requestId，不能因丢回执重复启动。原版、用户副本和历史运行保持各自的固定身份与摘要。
