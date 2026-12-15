# Coding SOP 文件交付补齐：已批准实施范围

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

[English](2026-12-10-coding-sop-delivery-en.md) · [上次真实验收](../acceptance/p9-coding-sop-20261209.md)

2026-12-10，用户批准按顺序实施以下六步，并要求完成真实 Coding SOP 全流程验收。本补充基于上次运行暴露的文件交付、正式接受、错误诊断和原生执行投影缺口；不是既有 SOP 的文件化迁移。

实施状态：六步均已完成，本地部署与修正后的真实全流程验收通过。详见[验收记录](../acceptance/p9-delivery-20261210.md)，其中保留首轮失败、人工诊断、测试跳过项与路径限制。本文件保留批准的实施边界，不作为后续发布授权。

## 六步与归属

| 顺序 | 实施内容 | 归属与边界 |
| --- | --- | --- |
| 1 | Runtime 明确声明文件、报告和交付恢复能力；文件阶段记录结构化必需文件、operation 与评审要求 | 平台共享 contracts / SDK；能力描述不替代授权，也不等同于 execution review 支持 |
| 2 | Codex 消费标准 delivery，读取原沙箱文件，创建不可变 Artifact 版本并返回标准结果 | LoopFactory 使用现有公开 Sandbox、Artifacts、Artifact Content 能力；Coding 路径和 CLI 协议不进入 NsJail |
| 3 | Provider 可选被动恢复交付；沿用原 Invocation、Provider、作用域与修订 | 平台复用现有恢复入口，保留 Runner 分支；恢复不接收启动能力，不重跑 Coding |
| 4 | 文件阶段 summary 接受前验证必需 Artifact、文件名、作用域和所声明的评审要求 | 平台任务接受边界；普通任务与既有历史决策保持原语义；通用任务编辑不能移除宿主要求 |
| 5 | 已知执行结果与产物收集结果分别保留，具体错误码进入原事件与结果上下文；原生任务只读检查收敛同一 Invocation 投影 | 平台复用现有执行控制、授权与 CAS，不引入调度器，不从未知状态重放执行 |
| 6 | 更新总 Assistant 与文件阶段助手上下文，在新项目由 Assistant 自主创建新 SOP，真实实现并独立验证 | LoopFactory 提供业务指导；平台提供工具。声明版本、原包摘要、两次 Coding Invocation、正式接受和整个 Pipeline 分别核对 |

## 原则与限制

- Artifact 保留原执行用户与项目归属，遵守既有任务证据校验。文件是可编辑的工作区素材；发布版本与已交付 Artifact 是不可变证据。文件路径、CLI 的 pass 或 `invocation_result` 不能替代所需 Artifact。
- 权限、作用域、修订和防重复副作用由宿主边界执行；阶段选择、实现、测试及可恢复诊断由 Agent 根据工具结果决定，不固定工具调用序列。
- 执行成功、文件收集成功、任务正式接受、独立测试通过和 Pipeline 完成是不同事实。缺失文件在正式接受前阻止接受，不事后伪造证据。
- 固定文件选择的恢复不能换文件；未选定路径的 files 请求允许在原授权范围内补充选择。恢复重读原执行文件并复用固定版本幂等键；源内容变化明确报错。
- 当前 Codex 支持 `files` 和报告交付，不支持宿主生成 archive。CLI 可生成 `.tgz`，作为普通文件交付。每文件最多 4 MiB、每次总量 24 MiB、最多 30 个文件；阶段必需文件采用唯一文件名。
- 独立 Codex 验证阶段不等于平台 execution-review 认证。实际 Runtime 未声明该模式时，不得声称获得认证，也不得降低既有 SOP 的门禁。
- 既有失败运行和接受记录保留。本地部署与验收获准；Git 推送、npm 发布、生产部署不在本次范围内。

## 数据与兼容

新增可空 `xpert_project_task.fileDelivery` JSONB 列，采用幂等 SQL 迁移及只读验证；旧任务为空。平台 SDK 增加可选能力描述与 Provider 恢复方法，原 Runner 路径继续工作。LoopFactory 仍为配对 SDK 的私有预览，不能由本地候选构建推断已发布 npm SDK 的兼容性。

总 Assistant 模板更新为 4 / manifest 4.0.0，文件阶段助手为 2 / manifest 2.0.0。安装实例须通过公开编辑/同步与发布接口升级，保留模型、环境和账号；插件刷新本身不改写 Assistant。
