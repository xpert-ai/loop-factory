# P9-DECLARATIVE 第 1–6 步验收记录

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

[English](p9-declarative-20261209-en.md) · [实施方案](../plans/2026-12-09-platform-pipeline-authoring.md)

2026-12-09。用户明确批准按顺序实施第 1–6 步并完成测试验收。第 7 步专用管理界面保留为后续工作。

## 实现位置与范围

- Xpert：`<worktrees>/pipeline-authoring/xpert`，分支 `codex/pipeline-authoring`，基线 `3d15ec60e8be`，包含已合入的 P8。验收针对当前未提交修改。
- LoopFactory 只更新方案、审核与验收记录；没有把 Coding 专有规则加入平台。
- 功能说明：Xpert 仓库的 `docs/zh-Hans/guides/project-pipelines/declarative-authoring.mdx` 和 `docs/en/guides/project-pipelines/declarative-authoring.mdx`。
- 完整 JSON/YAML 示例：`docs/examples/pipeline-authoring/file-sops/`，同一个 `platform/general` 项目可选择顺序交付或并行草稿模板。

| 步骤 | 实现结果 |
| --- | --- |
| 1 契约 | Xpert 扩展版本 4、独立 `pipelineTemplates` 组件、精确资源引用、发布输入和持久回执；保留旧版本 1/2/3 |
| 2 解析与目录 | 原生 DSL/form、阶段说明和 Skill 内容摘要；原生贡献、Project App、新模板汇聚，支持已有项目选择多个 SOP |
| 3 能力与校验 | 使用当前作用域内真实 registry；区分缺能力、缺运行适配器、错误输入端口和非法图；不调用业务操作 |
| 4 workarea 发布 | 授权 Volume 读取、受限快照和二次摘要、幂等请求、原子发布回执、提交结果查询和中断恢复 |
| 5 绑定与执行 | 固定包及组件版本、仅允许表单字段修改、保留历史引用、file-stage 精确资源交付、沿用正式接受及 P8 |
| 6 Assistant 工具 | 可配置 `pipeline-authoring` middleware，提供 6 个通用工具；文件编辑及启动/结果复用既有能力 |

所有新工具要求 `changeSummary`，身份来自可信执行上下文。权限在调用时复查，可恢复错误返回结构化结果，取消和中断继续由执行生命周期处理。平台没有强制工具顺序，也没有新增供插件调用的 SDK Capability。

## 自动化验收

| 检查 | 结果 | 覆盖 |
| --- | --- | --- |
| 声明契约及配置表单 | 2 suites，22 passed | 严格字段、版本、路径、引用、表单 |
| Agent Plugin 全量回归 | 56 suites，520 passed | 新模板、旧包、目录、发布、版本、权限、快照、证据、清理；启用真实 PostgreSQL 与 release-video 夹具 |
| 平台工具、DI、目录及 P8 | 8 suites，103 passed | middleware、实际共享 registry 导入、配置身份、完整工具至原生运行链路、启动上下文、原会话事件 |
| 联调诊断补充回归 | 4 suites，44 passed | 具体版本引用、表单字段、未写入状态、修正后重试，以及实际 DI/原生执行链路 |
| 原生 managed/default configuration | 2 suites，86 passed，1 existing skipped | 调度、配置重试、执行与恢复；保留原有跳过项 |
| 数据库迁移 | passed | 新安装、历史 Entity/SQL 升级、旧数据保留、重复 apply/verify、漂移拒绝及 SQL-managed 约束 |
| contracts/SDK 制品消费 | passed | CJS/ESM 全部公开入口，node/NodeNext/bundler 严格 TypeScript 消费 |
| Desktop 完整隔离验证 | 740 tests：714 passed，26 按平台条件 skipped | 依赖隔离、安装检查、全量测试、类型检查和 renderer 构建 |

PostgreSQL 测试使用独立容器和随机 schema，不重置本地业务库。平台端到端测试真实调用 middleware 工具、包存储、事务、Definition/Binding 和原生调度器；业务执行器使用明确的中性测试适配器，不冒充真实模型。

端到端验证：从 workarea 发布 v1，配置重试得到相同绑定，启动并行分支，再发布和选择 v2；v1 两个操作继续读取原说明，v2 返回更新内容。恢复验证包含同请求并发、同版本改内容拒绝、事务回滚、提交后响应丢失及独立连接重建服务后的回执查询。

## 本地部署与真实 Assistant

已通过真实模型联调及数据库核对。标准构建、正式 schema apply/verify 和服务启动成功，API 健康检查通过。本次使用既有业务数据库与插件存储，新增独立验收 Assistant 和通用项目；保留原日常项目、模型配置和 Coding 账号。

真实 Assistant 使用既有 `qwen3.7-plus` 模型，从提供的四文件参考包在 `sops/p9-authored` 创建自己的声明包，并依据校验诊断自行删除不适用于 terminal 图的执行器槽和表单槽。原参考文件内容保持不变。随后通过平台工具发布、查询持久回执、配置、启动并读取结果。核对结果为：1 份 `published` 回执、1 个项目绑定、1 次 `completed` 运行，运行快照中的精确资源引用与发布回执一致。P8 完成事件回到启动会话，事件投递为 `settled`，原调用和事件续接的 Assistant 执行均为 `success`。

这不是一次从首轮到末轮无中断的模型运行：前两轮因诊断不足而反复调用并达到图步数上限。修复诊断后，旧会话又被模型服务的重复调用检测拒绝；保留其文件、回执与失败记录，在同一项目的新会话中依据原发布回执恢复，最终完成闭环。没有替 Assistant 手动修正声明、代调配置或代启动。独立验收 Assistant 的图步数上限由 100 调为 200，模型和权限保持不变。

真实模型烟雾测试仅含 terminal 节点，业务操作数为 0；验证的是文件编写与发布/配置/启动/事件链路。并行执行、版本固定和资源传递由前述真实 PostgreSQL 与原生调度器测试验证，其执行器为明确的中性夹具。本记录不宣称完成了真实 Coding 或外部 CLI 业务验收。

## 验收中修复

- 迁移测试的历史夹具最初预建了本次才新增的回执表。将其正确列为 post-baseline 表，验证历史升级时由正式迁移创建并保留约束。
- Desktop 的资源组件类型映射补齐 `pipeline_template` 及四种语言名称；没有实现第 7 步管理界面。
- 完整服务启动发现 authoring 不能读取仅在项目模块内部提供的 registry。提取 `ProjectPipelineRegistryModule`，由 authoring 和 execution 显式导入，共用实例；DI 测试验证导入关系和没有重复 provider。
- 新 worktree 的本地依赖布局存在 React peer 版本及跨 checkout 框架类身份冲突。仅对本地 `node_modules` 做有记录的对齐，未修改包版本或锁文件；修复后通过标准构建。启动重试保留失败记录，使用既有单次恢复语义。

- 真实模型联调暴露出原生校验只返回 `custom`、配置错误只返回 `HTTP_400` 的问题。现保留原始机器错误码、字段路径、正确声明引用及表单键；明确 `not_applied` 与 `not_confirmed`，并补充工具参数说明与 HTTP/工具回归。

## 使用与后续边界

- 目前只开放有项目上下文的 workarea；发布及回执查询要求资源管理员，配置要求项目管理权限。普通成员发布、项目私有包和无人值守委托仍是后续权限产品项。
- `published` 表示资源发布，`runtimeReadiness: not_checked` 不代表执行环境就绪。启动时仍检查实际权限、Assistant、Runtime 和依赖。
- 文件声明只能组合已安装能力；任意 Coding 操作、候选集合、Code Review、Git/PR 和 CI 语义仍由 LoopFactory 适配器提供。
- 本记录覆盖的第 1–6 步未包含 UI 或日常总 Assistant；后续第 7 步及现有总 Assistant 升级见[接入验收记录](p9-step7-20261209.md)。
- 未执行远程发布或生产部署。已使用的新资源版本必须保留其解析支持，不能直接回退到不识别版本 4 的服务器。

## 可复验材料

源码测试集中在 Xpert 的 `agent-plugin/pipeline-templates/`、`agent-plugin/publication/`、`xpert-project/plugins/pipeline-authoring/` 和 `pipeline-authoring.postgres.spec.ts`。迁移测试入口为 `node tools/scripts/test-schema-migrations.cjs`；Desktop 使用 `.deploy/desktop/README.md` 的完整隔离入口。

身份信息、原始会话、回执、产物和日志保留在仓库外。用例数按每次命令分别记录，重复运行不合计。
