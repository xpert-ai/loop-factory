# LoopFactory

一个完整的 Xpert 插件：共享 Coding Agent 账号、Runtime Provider 和工作台，内含 Coding Project、Code Review、Software Delivery 三个 SOP 模块。对外仅安装、配置和发布 `@xpert-ai/plugin-loopfactory`。

- Coding Project：文件交接、本地软件包实现、独立验证与交付。
- Code Review：本地 Git / GitHub PR 审查、独立审查角色、问题工作台与受控评论。
- Software Delivery：仓库、CI、人工审批和发布证据。
- 共享能力：Codex 账号、多账号默认选择、沙箱执行、执行与认证扩展契约、原生流水线看板。

平台继续拥有 Project Pipeline 调度与 Agent Invocation 生命周期。角色独立、项目权限和人工审批不会因为合并安装包而合并。

配置分组为 `runtimes`、`codingProject`、`codeReview`、`softwareDelivery`。Runtime 通过账号 View 管理认证；GitHub 使用 `codeReview.githubIntegrationId` 引用平台 Integration。实体表统一位于 `plugin_loopfactory_*`，不提供旧插件入口、旧账号迁移或旧配置回退。

构建将四个 private 模块的编译结果、Views、Skills、资源及原始许可证复制到本包 `modules/`。Nest 装饰器元数据保留，SDK、Contracts、TypeORM 由宿主提供；Provider 在根模块完整声明以接受宿主归属和冲突预检。公开扩展入口为 `@xpert-ai/plugin-loopfactory/contracts` 与 `/extensions`。

原生应用初始化会发布总协调入口及 14 个独立场景助手。项目 SOP 看板提供绑定、角色和账号来源的只读配置检查；实际执行条件须另行验证。

当前是源码预览，使用固定平台提交构建的配对 Contracts/SDK；CI 自动构建并校验锁定摘要，不依赖人工提供下载地址。已在本地配对环境安装和运行，尚未发布到 npm；预览期间版本 PR 和 npm 发布保持关闭。参见[开发与使用说明](https://github.com/xpert-ai/loop-factory#develop)和[发布指南](https://github.com/xpert-ai/loop-factory/blob/main/docs/development/releasing.md)。

组合包包含 MIT 和 AGPL-3.0 组件，各组件沿用原许可证，见 `THIRD-PARTY-NOTICES.md`、`licenses/` 和各模块的 `LICENSE`。
