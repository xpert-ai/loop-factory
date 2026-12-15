# 产品功能设计

> 当前用户功能说明已整理为[中文](../features/zh-CN/index.md)与[English](../features/en/index.md)。本目录保留详细设计和文件契约。后续工作见[开发交接](../development/handoff.md)。

此目录记录用户行为与边界；规划功能单独标注，早期阶段的实测范围见[实施验收记录](../implementation/acceptance.md)。

- 审查场景：[固定本地版本审查](features/review-local.md)
- 执行场景：[Coding CLI 文件交接](features/coding-file-handoff.md)
- 账号管理：[LoopFactory 账号管理 Views](features/coding-agent-accounts.md)（插件内实现，设备登录与保存后的页面已本地验收）
- 认证复用：[一次登录、对应程序自动复用](../plans/coding-agent-auth-architecture.md)（Codex 跨任务、重启及取消后复用已验收；范围见 [M3A](../implementation/m3a-runtime-accounts.md)）
- 交付流程：[本地软件包流水线](processes/package-local.md)（真实成功路径、返工后新轮次交付已通过；完整异常矩阵待验收）
- 扩展架构：[执行、认证来源与管理入口](../plans/runtime-auth-extension-design.md)（公开贡献契约与未知合成来源已验证；具体外部产品未适配）
- 外部适配示例：[Pro Docker 与 Cloud Computer](../plans/pro-docker-cloud-computer-compatibility.md)（未来独立插件，非核心前置条件）
- 通用入口：[SOP 目录助手](../../packages/loopfactory/README.md)
- 项目运行：[管理看板与原生流水线导航](features/project-dashboard.md)

平台 Project Pipeline 是唯一调度者。看板和文件交付 SOP 的实测范围见实施记录；已通过的本地成功路径不代表所有 SOP 分支、平台正式接受或生产发布均已验收。
