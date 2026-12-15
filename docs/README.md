# LoopFactory 文档 / Documentation

## 从这里继续 / Resume work

- [换机开发与当前待办](development/handoff.md) · Development setup and open checks
- [标准 SOP 与对话式创建操作单](acceptance/sop-walkthrough.zh-CN.md) · Manual walkthrough
- [1.4.0 验收结论与限制](acceptance/sop-1.4.0.md) · Acceptance scope

## 使用指南 / User guides

| 中文 | English |
| --- | --- |
| [功能概览](features/zh-CN/index.md) | [Feature overview](features/en/index.md) |
| [安装、入口与配置检查](features/zh-CN/getting-started.md) | [Installation and setup checks](features/en/getting-started.md) |
| [编写、导入与改编 SOP](features/zh-CN/sop-authoring.md) | [Author, import and customize SOPs](features/en/sop-authoring.md) |
| [账号与 Coding Runtime](features/zh-CN/accounts-runtime.md) | [Accounts and Coding Runtime](features/en/accounts-runtime.md) |
| [固定版本代码审查](features/zh-CN/review.md) | [Fixed-revision code review](features/en/review.md) |
| [本地软件包交付与返工](features/zh-CN/package-delivery.md) | [Local package delivery and rework](features/en/package-delivery.md) |
| [看板、通知与文件下载](features/zh-CN/dashboard-events.md) | [Dashboard, notifications and downloads](features/en/dashboard-events.md) |
| [现有交付模块与使用边界](features/zh-CN/existing-delivery.md) | [Existing delivery modules and limits](features/en/existing-delivery.md) |

## 开发与发布 / Development and release

- [本地开发](../README.zh-CN.md#本地开发) · [Local development](../README.md#develop)
- [标准 SOP 清单 / Standard SOP manifest](../packages/loopfactory/sops/plugin.json)
- [源码来源 / Source provenance](migration/sources.json)
- [发布指南 / Release guide](development/releasing.md)

## 设计与历史记录 / Design and history

下列资料保留当时的方案、失败记录与复验结果。继续开发前先读[开发交接](development/handoff.md)，避免沿用旧工作树、版本或审批状态。

| 主题 | 主要资料 |
| --- | --- |
| 产品与领域契约 | [产品设计](product-design/index.md) · [本地交付蓝图](product-design/processes/package-local.blueprint.json) |
| 规划与平台边界 | [源码基线](plans/source-baseline.md) · [总体计划](plans/2026-12-07-loopfactory-plan.md) · [平台改动](plans/platform-change-review.md) · [扩展设计](plans/runtime-auth-extension-design.md) |
| SOP 设计与交付 | [声明式 SOP](plans/2026-12-09-declarative-sop-authoring.md) · [平台实施](plans/2026-12-09-platform-pipeline-authoring.md) · [交付补充](plans/2026-12-10-coding-sop-delivery.md) |
| 批次评审 | [分批记录](reviews/2026-12-08-staging-plan.md) · [增量整理](reviews/original-commits-staging-20261209.md) · [历史文档分类索引](reviews/2026-12-09-documentation-audit.md) |
| 基础能力 | [实施与验收](implementation/acceptance.md) · [P8 事件和回传](acceptance/p8-events-20261209.md) |
| 模板管理 | [声明与工具](acceptance/p9-declarative-20261209.md) · [管理界面和总助手](acceptance/p9-step7-20261209.md) |
| 编码与交付 | [最初失败](acceptance/p9-coding-sop-20261209.md) · [交付修复](acceptance/p9-delivery-20261210.md) · [无人干预复测](acceptance/p9-paths-unattended-20261210.md) |
