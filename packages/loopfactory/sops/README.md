# LoopFactory 标准 SOP 文件包

`loopfactory-standard-sops@1.4.1` 包含五个适用于 `@xpert-ai/plugin-loopfactory:loopfactory` / `coding` 的声明式组件。

| 组件 | 场景 | 助手槽位数 | 配置 |
| --- | --- | ---: | --- |
| `feature-pr@1.1.1` | 从明确的功能需求到可审查的 PR | 5 | [声明](sop.json) · [流程图](pipeline.json) · [表单](form.json) |
| `bugfix@1.0.1` | 从可复现的缺陷到有修复前后证据的 PR | 6 | [复现与回归规则](bugfix/README.md) · [声明](bugfix/sop.json) · [流程图](bugfix/pipeline.json) · [表单](bugfix/form.json) |
| `design@1.0.1` | 方案评审与冻结 | 3 | [声明](design/sop.json) · [流程图](design/pipeline.json) · [表单](design/form.json) |
| `frontend@1.0.1` | 前端预览到 PR | 6 | [声明](frontend/sop.json) · [流程图](frontend/pipeline.json) · [表单](frontend/form.json) |
| `release@1.0.1` | 发布与安装 | 4 | [声明](release/sop.json) · [流程图](release/pipeline.json) · [表单](release/form.json) |

五个组件都由本地总 Assistant 使用通用 SOP Tools 生成初稿，再经工程校对。声明、流程图和阶段文件交给 Xpert 解析与调度。模板身份为 `agent-plugin:<包名>:<组件名>@<组件版本>`。助手槽位的 `selectionKey` 和 `appointmentId` 均留空（`null`），配置项目时由平台一起绑定。

## 多语言与版本

五个模板的标题、描述、泳道、阶段、工作节点、人工决定及结果、配置表单和阶段 Markdown 均提供英文、简体与繁体中文。运行时按用户语言选择阶段文件，其他语言回退英文。机器标识、端口、结果代码和交付文件名不随语言变化。

所有路径以包含 plugin.json 的包根目录为基准。部分组件共用 PR 和交付阶段的三语说明。变更共用文件时，所有引用组件的内容摘要都会变化，若已有发布版本，须同步升级受影响的组件版本。单独修改缺陷诊断文件只影响 bugfix 的组件摘要。

**模板校验和可改编性不等于完整业务验收。** 真实 GitHub PR/CI 闭环尚未验收；本次没有 push、创建 PR、合并、npm 发布或部署。独立 Coding 验证不是 execution-review 协议认证。文件阶段的正式任务接受检查 Artifact 契约，不提供额外的宿主 PR/CI 自动认证。

## 安装和使用

1. 仓库运行 `corepack pnpm pack:plugins`，得到原生插件归档以及 `loopfactory-standard-sops-1.4.1.zip`。
2. 在 **插件 → Agent 插件** 导入 SOP ZIP；也可把本目录完整复制到获准项目的独立 workarea 目录，通过 SOP Tools 校验、发布。原生插件安装不会自动替管理员发布声明资源。
3. 在 **流水线模板** 中选择组件，为 Coding 项目配置流水线。按所选模板的表单，为每个槽位选择一位已发布的阶段助手。确认助手具备该岗位所需的能力，包括委派 Coding Runtime、读取文件和正式接受 summary。只读的总协调入口不能担任阶段执行者。
4. 实现、验证和审查应分配独立角色及不同的 Coding Invocation。槽位本身不自动证明模型、Runtime、账号或职责独立性，配置和启动前须检查。
5. 默认审批规则是当前项目 `owner` / `manager`，由原生 human_gate 实施。当前表单只配置助手，没有审批人字段；更改审批规则需改编声明并发布新版本。
6. 发布、配置、启动是独立操作。启动上下文必须携带完整业务需求和下列输入，发布模板不授权远端操作。

必要输入：

- `repositoryPath`、`candidateDirectory`：已授权项目根下的相对路径；不能指向其他项目或共享宿主目录。
- `repository`、`baseRef`、`baseSha`、`headRef`：精确目标和基准，不能猜测默认仓库或分支。
- `requiredChecks`：非空的必需 CI 检查名称；没有检查不能被当成 CI 已通过。
- 原始需求、验收用例、验证命令、范围限制与允许动作。缺失时停下补充，不静默降级。

## feature-pr 流程与文件契约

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

> 基于已复制的 feature-pr 标准 SOP 创建我的团队流程：使用新包名 team-feature-pr，保留两个组件并同步更新它们的模板身份。仅调整 feature-pr，限定项目 owner 审批，并在代码审查时额外交付 compatibility.md。同步修改相关声明和阶段说明，校验并发布，但不要配置、启动或操作远端。

新包名必须同步到清单内每个组件的 `template.key`，并使 `binding.templateRef`、`form.templateRef` 与组件版本一致。包版本在 plugin.json，组件版本在 sop.json 和 pipeline.json。后续任何阶段说明、Skill、文件或图变更都发布明确的新版本；同身份同版本不可覆盖不同内容。

修改阶段交付时同步修改 sop.json 的 files、阶段说明及前后序证据契约；新增节点同时更新 Pipeline、stages 映射和 form 槽位。优先保留现成的正式接受、独立验证和人工门禁，不把换名复制当成新权限。

使用同一套目录/能力发现、文件工具、校验、发布、项目配置和启动工具。静态校验不会执行 Coding，也不授予发布权限。发布结果未知时查询原 requestId，不能因丢回执重复启动。原版、用户副本和历史运行保持各自的固定身份与摘要。
