# 文件交接与 Agent 自主执行

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-07 · 规划草案 0.3 · 按用户建议调整架构，尚未实施。
> 对应[总体计划](2026-12-07-loopfactory-plan.md)与[平台审核清单](platform-change-review.md)。

## 1. 核心原则

**NsJail 保持独立和领域无关；Coding 需求优先以文件交接，由 Agent/CodingAgentCLI 自主理解、实现、判断、验收和执行获准交付。**

不把一份复杂业务 API 改名为文件协议后原样搬进平台。文件是 Agent 可以阅读、编辑和交付的工作材料；结构化字段只承载流程交接必需的信息。NsJail 不解析这些文件，也不判断任务成功。

该原则调整实现方式，不取消 Xpert Project Pipeline，不改变现有授权，也不额外扩大人工审批范围。已经明确的 SOP 人工关口继续有效；节点内可自主完成的动作不增加重复审批。

## 2. 各层职责

| 层 | 负责 | 不负责 |
| --- | --- | --- |
| NsJail | 通用进程、文件边界、隔离、资源、日志、退出/停止观察 | Coding 需求、Agent 协议、Git/PR、验收、业务重试、交付判定 |
| 新增 Agent Runtime Provider（LoopFactory 插件） | CLI/SDK 协议、认证配置、私有 HOME、会话、活动与 checkpoint | 重新审查业务代码或替业务报告作结论 |
| Xpert Platform | 项目与身份、流程调度、执行记录、权限、文件与 Artifact 版本 | 为 LoopFactory 内置测试规范、发布策略或质量评分 |
| LoopFactory | SOP、任务书、角色/Skills、文件准备与收集、最小交接校验、报告展示 | 第二个流程引擎、隐藏的 Agent 工具调用脚本 |
| Agent/CodingAgentCLI | 读需求和文件，自主选工具、测试、修复、判断及获准交付，输出依据与结果 | 自授权限、修改平台执行身份、伪造审批/外部回执 |

Provider 的生命周期与分包方案见[总体计划第 10.4 节](2026-12-07-loopfactory-plan.md#104-agent-runtime-provider-实现蓝图)。CLI 协议与执行环境分别表达，Provider 不接管 SOP 的业务判断，不另建运行注册表。

自检标准：同样的 NsJail 接口能否运行与 Coding 无关的普通进程/文件任务？如果要在 NsJail 新增 `PR`、`reviewer`、`testPassed` 或 `release` 字段，优先重新划分职责。

## 3. 控制面与文件交接

```text
Project Pipeline 派发已授权节点
  → LoopFactory 准备任务文件、固定输入引用和可写输出目录
  → 新 Runtime Provider 经现有公开环境接口启动 Agent/CodingAgentCLI
  → Agent 读文件，自主实施/分析/验证/交付，生成报告与产物
  → LoopFactory 收集明确提交的文件，校验身份/版本/完整性并封存
  → 通过既有 Pipeline adapter 交付结果引用和 decision
  → Pipeline 按模板推进、等待或进入下一业务 Round
```

文件不取代平台持久化执行记录。不能以“出现某个文件”就认定当前节点完成；原执行身份、提交边界、结果封存和已声明的流程条件仍要对应。文件监听或定时扫描仅用于发现提交，不能成为另一套调度器。

业务结论由 Agent 给出。确定性 router 将已提交的 `pass/rework/blocked` 映射到模板分支，不再次推理“代码是否足够好”。技术校验失败返回具体文件/字段问题给 Agent，由 Agent 决定修复或报告阻塞，不在 middleware hook 中偷偷重试或改写结论。

## 4. 最小文件约定

以下为拟定的 LoopFactory 内部目录示例，不是 NsJail RPC、平台 SDK schema 或已经实现的路径。

```text
handoff/<attempt>/
  input/
    context.json         # 插件生成：授权任务绑定、固定输入引用
    task.md              # 需求、角色目标、验收条件、必要约束
    source/              # 固定候选或其可访问的只读快照
    prior/               # 上游已封存的方案/审查报告等
  output/
    report.md            # Agent 的分析、判断、依据、不确定项
    result.json          # 最小交接封套
    artifacts/           # 候选包、patch、测试日志等实际产物
```

示例中，`context.json` 由 LoopFactory 从受信任执行上下文准备；模型不用抄写 tenantId、operationId、invocationId、credential 或一串业务 UUID。不可变输入不能被输出文件覆盖。若需要安装依赖、编译或测试，另给工作目录，不修改封存候选。

`result.json` 的最小概念示例：

```json
{
  "version": 1,
  "decision": "pass",
  "report": "report.md",
  "files": ["artifacts/test.log", "artifacts/candidate.tgz"]
}
```

- `decision` 是该节点已声明的有限业务结论；不同节点可以不同，不强迫所有 SOP 使用同一个状态枚举。
- `report`、`files` 仅是输出根目录内相对路径；路径、大小、类型和越界由提交边界校验。
- Task/Invocation、来源、候选引用、收集时间、Artifact version/hash 由插件/平台结合受信任上下文补充，不信任 Agent 自报身份或摘要。
- 需要 UI 行内定位的问题列表可另用 `findings.json`，需要机器读取的部署回执可另附 receipt；这些是场景扩展，不要求每一步填写全套 schema。
- 任务结果的自然语言解释和业务依据留在 Markdown，不把每一句结论转成硬编码校验规则。

这里的 `pass` 是 Agent 对当前节点的结论，不是 OS 退出成功、平台正式任务接受或生产发布授权。界面必须标明其来源和含义。

## 5. 提交、封存与恢复

Agent 在输出目录写草稿，自主修改，准备交接时显式提交。优先使用现有文件/结果提交入口；若 CLI 只能写文件，则在节点契约中约定最后原子写入 `result.json` 作为提交信号。不要让未写完的草稿触发下游。

提交收集归 LoopFactory 的既有 operation/执行观察逻辑：确认来源仍为当前 attempt，读取声明文件并固定字节，生成不可变 Artifact 和摘要后记录回执。提交信号不代表文件已经稳定；复制过程中变动、缺文件或非法引用均返回可修复错误，不封存混合版本。底层如果缺通用稳定文件收集能力才申请 P1/P5，不让 NsJail 认识 manifest 的业务语义。

传输成功只证明文件收集成功。进程退出、业务结论、独立验收、平台正式接受和远端发布确认分别记录。对需确认进程退出的执行，文件提交也不能绕过平台现有生命周期约束。

恢复优先观察同一 Invocation、已有提交及封存回执。重复收集同一提交应幂等；旧 attempt 或已过期输入不得推进新轮次。遇到未知外部结果，Agent 可检查并解释；平台不自动重放原 push、评论或发布。

## 6. 三类场景怎样使用

### Code Review

输入：需求/审查目标、固定 base/head 或本地快照、diff、已有检查日志。Reviewer 自主阅读和分析，输出 `report.md`，需要行内展示时附 findings 文件。Verifier 自主复核争议和证据；是否阻断、建议返工以及覆盖不足由报告表达。

读取能力受限与业务判断自主并不冲突。只读审查不运行不可信仓库脚本；需要运行验证则使用独立的执行验证角色。发布既有 GitHub review 可继续使用现有受控 adapter，文件作为输入/输出，凭据无需交给模型。

### Software Delivery

输入：需求任务书、当前仓库/候选、验收条件和获准目标。CodingAgentCLI 自主规划实现、运行测试、修复问题、准备提交；输出代码/patch、测试日志、实现报告及候选引用。

下游 Agent 读取这些文件自主验收，不要求 NsJail 检查某个测试名或判断覆盖率。已授权的交付 Agent 可通过 CLI 或受控工具提交 PR，写入真实回执；原有 Gitea 全流程的受保护合并/发布关口保持，新增 SOP 用新版本表达新的职责。

### Coding Project

Developer 交付 package/manifest/说明；独立验收 Agent 在固定候选上安装、运行和判断，交付验收报告；Delivery Agent 按已有授权导出或安装，并保存操作依据和外部结果。

新文件型 SOP 可以真实展示“Agent 验收通过”。旧模板如果要求平台 formal acceptance，仍须真实完成该步骤；没有桥接时标为未正式接受，不伪造记录。必要桥接按 P2 单独审核，业务验收知识仍留在 Agent/Skills。

## 7. Agent 自主性的具体约束方式

- 任务书说明目标、输入、可访问范围、预期交付和已存在的硬约束；实现方法、工具顺序、测试选择和修复路径留给 Agent。
- Skills 提供知识与可选操作范例，不在 wrapModelCall/wrapToolCall 等 hook 中嵌入业务状态机或强制工具序列。
- Agent 可发现需求冲突、缺资料、未复现问题或验证不足，提交 `blocked`/`rework` 及解释；格式错误返回诊断，不悄悄改成通过。
- 技术重试与业务返工分开。仅执行明确配置的预算和旧模板已有次数，不为新流程统一增加任意业务重试上限。
- 交付判断与执行可由 Agent 完成，但实际权限、目标范围和已规定的人工关口由平台/工具保持。无需为每次可逆文件编辑新增人工确认。

## 8. 对原计划的调整

| 原设计倾向 | 本版调整 |
| --- | --- |
| 先建设 NsJail 专用 Coding Runner | 优先在插件侧新增 Agent Runtime Provider，复用公开通用执行/文件接口；有明确接口缺口才申请平台改造 |
| 为 NsJail 建 execution review verifier | 撤回预设；Agent 读候选、自主测试、交付报告 |
| 所有 SOP 依赖平台 formal acceptance | 新文件型业务结论与既有正式接受分开；旧语义保持，桥接按需 |
| 业务需求优先变成能力 API | 优先任务书、候选、报告和产物文件；有真实接口缺口才申请 |
| 后端判定测试是否足够、是否交付完成 | Agent 给出业务判断；后端只验证明确授权、来源/版本/完整性及真实外部回执 |

验收本原则时应证明：同一 NsJail 可以跑普通非 Coding 任务；替换 Codex/Claude 或更改测试策略无需修改 NsJail；报告无法越权或混入旧候选；业务验收确实来自 Agent；首个文件交接闭环不依赖预先新增平台业务 API。
