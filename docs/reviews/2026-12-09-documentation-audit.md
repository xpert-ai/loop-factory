# 文档审核与转换记录 / Documentation audit

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

审核日期：2026-12-09。源码基线：本地 HEAD `c4d2888`。工作区原有 `docs/` 及多个模块文档未跟踪；保留这些内容，没有暂存、提交、推送或改动运行环境。

## 审核方法 / Method

核对文档目录、总体与补充计划、产品设计、实施/验收记录、模块说明，针对当前声明检查目录与角色注册、配置检查、账号/Runtime、文件交付、交付展示和既有交付模块源码。本文是文档与实现证据的状态审核，不是全量代码安全审核。运行结论引用既有记录；本次没有重跑模型业务、测试数据库或检查远端发布状态。

Reviewed the documentation inventory, plans, designs, implementation/acceptance records and module guides against relevant registrations and source wiring. This is a documentation/evidence audit, not a comprehensive code security review. Runtime claims cite existing records; no business runs, database tests or remote publication checks were performed.

## 转换结果 / Outputs

- [中文功能入口](../features/zh-CN/index.md) / [English feature index](../features/en/index.md)：六个对应主题，均包含行为、验收范围和源码/回执链接。
- [剩余实施与验收](../plans/2026-12-09-remaining-work.md) / [Remaining work](../plans/2026-12-09-remaining-work-en.md)：分开记录未实现功能、已有功能的验收缺口及发布待核实事项。
- 历史方案与审批保留在原路径；原文中的阶段性事实不覆盖，增加现行入口说明。开发发布指南中的历史远端状态继续作为历史信息。

## 关键判断 / Findings

| 项目 / Area | 判定 / Finding | 依据 / Evidence |
| --- | --- | --- |
| 单插件、角色发布、预检 / Single plugin, roles, preflight | 已实现且主路径本地验收；不是待开发 / Implemented, main path locally accepted | [首次使用](../implementation/unified-first-use.md)、[suite](../../packages/loopfactory/src/suite.ts)、[preflight](../../packages/loopfactory/src/preflight.ts) |
| 多账号 / Multiple accounts | 旧单账号设计过时；默认切换不改变在途身份 / Old single-account design is stale; running identity stays pinned | [账号回执](../implementation/multiple-coding-accounts.md) |
| package-local | 实现与两轮交付已有验收；源码目录为 scenario-adapter / Implemented and locally accepted; catalog says scenario-adapter | [目录](../../packages/loopfactory/src/catalog.ts)、[首次使用](../implementation/unified-first-use.md) |
| feature-pr | 无模板引用，仍未实现 / Empty template refs, still planned | [目录](../../packages/loopfactory/src/catalog.ts) |
| GitHub Review、Software Delivery | 有源码；真实统一环境闭环不可由本地包验收推定 / Source exists; full remote acceptance not established by package delivery | [Review](../features/zh-CN/review.md)、[既有交付](../features/zh-CN/existing-delivery.md) |
| P8 | 平台能力已有本地成功/失败/取消/重启记录；浏览器保存和原生 Desktop 点击仍有限制 / Local event paths verified with explicit client limits | [P8 回执](../acceptance/p8-events-20261209.md) |
| SDK/CI/发布 / Release | 脚本和隔离测试已做；远端状态本次未核验 / Tooling implemented; remote status not checked | [集成回执](../implementation/main-integration.md)、[发布指南](../development/releasing.md) |

## 修正的过时描述 / Corrected stale descriptions

账号设计页的旧独立插件名、单账号表述与实体归属已对齐单插件和多账号。Runtime README 删除当前 strict schema 不接受的旧配置兼容声明，并改用公开聚合包扩展入口。本地包设计页的目录状态已按源码更新。继承模块的旧版本/Computer 说明保留并标注历史范围；不把已实现功能重新写成计划。

The account design now reflects unified ownership and multiple accounts. The Runtime README no longer claims acceptance of removed configuration fields and uses the public aggregate extension entry. Package catalog status now matches source. Inherited module/version/Computer descriptions remain marked as historical references.

## 文档归类索引 / Document classification

以下索引保留原路径，方便继续核对；实现记录不自动变成用户功能承诺，审批记录也不等于实现或公开发布。Skills、AGENTS、法律声明、变更日志、生成 JSON 与本地制品不改写为功能文档。

Original paths are retained below. Implementation records are not blanket product guarantees; approvals do not establish implementation or publication. Skills, AGENTS, legal notices, changelogs, generated JSON and local artifacts are not converted into feature guides.

### 计划与授权历史 / Plans and approvals

- [LoopFactory 全面计划与 Coding SOP 蓝图](../plans/2026-12-07-loopfactory-plan.md)
- [LoopFactory 后续实施与验收盘点](../plans/2026-12-08-remaining-work.md)
- [Remaining implementation and acceptance work](../plans/2026-12-09-remaining-work-en.md)
- [后续实施与验收清单](../plans/2026-12-09-remaining-work.md)
- [Coding Agent 账号复用方案](../plans/coding-agent-auth-architecture.md)
- [文件交接与 Agent 自主执行](../plans/file-handoff-and-agent-autonomy.md)
- [P1-ADMISSION 0.1：未启动且无句柄的 Runtime 恢复](../plans/p1-admission-recovery-review.md)
- [Codex 本地 Runner 资源配置审核](../plans/p1-codex-resource-review.md)
- [P1-PROCESS-REJECTION 0.1：明确未启动与未知结果的收敛](../plans/p1-process-rejection-review.md)
- [P1 补充：API 重启后的已有沙箱连接（已实施并完成本地验收）](../plans/p1-sandbox-reconnect-review.md)
- [P1：Runtime Provider 的通用沙箱接线（已批准实施）](../plans/p1-sandbox-runtime-review.md)
- [P5-AUTH：LoopFactory 认证所需的通用执行接口缺口](../plans/p5-agent-auth-review.md)
- [P5-AUTH 具体接线：进程私有文件与插件后台操作](../plans/p5-auth-private-process-review.md)
- [P7-HISTORY 0.1：原生流水线历史轮次查询修复](../plans/p7-pipeline-history-review.md)
- [Xpert Platform 改造审核清单](../plans/platform-change-review.md)
- [外部适配示例：Xpert Pro Docker 与 Cloud Computer](../plans/pro-docker-cloud-computer-compatibility.md)
- [执行与认证扩展边界](../plans/runtime-auth-extension-design.md)
- [源码基线、迁移映射与工作区记录](../plans/source-baseline.md)

### 实施回执 / Implementation records

- [实施与验收记录](../implementation/acceptance.md)
- [本地 API 事件流崩溃调查（2026-12-08）](../implementation/local-sse-incident-2026-12-08.md)
- [M3A：账号基础、管理 View 与通用扩展](../implementation/m3a-runtime-accounts.md)
- [Xpert 主线集成与 SDK 消费者验证](../implementation/main-integration.md)
- [Coding Agent 多账号管理](../implementation/multiple-coding-accounts.md)
- [Codex Runtime 启动前拒绝与本地绑定修复](../implementation/runtime-admission-recovery.md)
- [当前 schema、CI/Release 与 SDK 集成准备](../implementation/schema-release-readiness.md)
- [单插件首次使用与配置检查](../implementation/unified-first-use.md)

### 验收 / Acceptance

- [P8-EVENTS 本地验收记录](../acceptance/p8-events-20261209.md)

### 详细设计与契约 / Detailed designs

- [Coding Agent 账号管理 Views](../product-design/features/coding-agent-accounts.md)
- [Coding CLI 文件交接](../product-design/features/coding-file-handoff.md)
- [项目运行看板与原生流水线入口](../product-design/features/project-dashboard.md)
- [固定本地版本审查](../product-design/features/review-local.md)
- [产品功能设计](../product-design/index.md)
- [本地软件包交付流水线](../product-design/processes/package-local.md)

### 工程指南 / Engineering

- [LoopFactory 单插件发布](../development/releasing.md)
- [Workspace foundation](../development/workspace-foundation.md)

### 审核历史 / Review history

- [第二批审核：P0/P6 外置加载与任务 Runtime 通用化](../reviews/2026-12-08-batch-02-platform.md)
- [第三批 A：SDK 通用沙箱契约](../reviews/2026-12-08-batch-03a-sdk.md)
- [第三批 B：NsJail Runner 进程私有文件](../reviews/2026-12-08-batch-03b-runner.md)
- [第四批 A：NsJail 宿主适配与被动重连](../reviews/2026-12-08-batch-04a-host-adapter.md)
- [第四批 B：Invocation 沙箱授权与执行接线](../reviews/2026-12-08-batch-04b-invocation.md)
- [第四批 C：独立插件后台操作与存储边界](../reviews/2026-12-08-batch-04c-plugin-operations.md)
- [第五批：无启动句柄的被动核实](../reviews/2026-12-08-batch-05-admission.md)
- [第六批 A：工作区与共享开发基础](../reviews/2026-12-08-batch-06a-foundation.md)
- [现有实现的分批审核与提交](../reviews/2026-12-08-staging-plan.md)
- [在原提交历史上整理增量暂存](../reviews/original-commits-staging-20261209.md)

## 验证 / Verification

仅执行文档链接存在性、中英文文件配对、引用路径及空白检查；没有为文档变更运行产品构建或业务测试。历史通过数不相加、不计为本次验证。

Validation covers documentation links, language pairs, reference paths and whitespace only. No product builds or business tests were run for these documentation changes. Historical test counts are neither added together nor claimed as current results.
