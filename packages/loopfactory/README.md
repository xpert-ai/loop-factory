# LoopFactory

一个完整的 Xpert 插件：共享 Coding Agent 账号、Runtime Provider 和工作台，内含 Coding Project、Code Review、Software Delivery 三个 SOP 模块。对外仅安装、配置和发布 `@xpert-ai/plugin-loopfactory`。

- Coding Project：文件交接、本地软件包实现、独立验证与交付。
- Code Review：本地 Git / GitHub PR 审查、独立审查角色、问题工作台与受控评论。
- Software Delivery：仓库、CI、人工审批和发布证据。
- 共享能力：Codex 账号、可选的 Claude Code API Key 账号、各自的默认账号选择、沙箱执行、执行与认证扩展契约、原生流水线看板。

平台继续拥有 Project Pipeline 调度与 Agent Invocation 生命周期。角色独立、项目权限和人工审批不会因为合并安装包而合并。

配置分组为 `runtimes`、`codingProject`、`codeReview`、`softwareDelivery`。Runtime 通过账号 View 管理认证；GitHub 使用 `codeReview.githubIntegrationId` 引用平台 Integration。实体表统一位于 `plugin_loopfactory_*`，不提供旧插件入口、旧账号迁移或旧配置回退。

构建将四个 private 模块的编译结果、Views、Skills、资源及原始许可证复制到本包 `modules/`。Nest 装饰器元数据保留，SDK、Contracts、TypeORM 由宿主提供；Provider 在根模块完整声明以接受宿主归属和冲突预检。公开扩展入口为 `@xpert-ai/plugin-loopfactory/contracts` 与 `/extensions`。

原生应用初始化会发布总协调入口及 14 个独立场景助手。项目 SOP 看板提供绑定、角色和账号来源的只读配置检查；实际执行条件须另行验证。

## 标准声明 SOP

总 Assistant 配套内置 `sop-authoring` Skill，随插件打包并通过模板依赖安装、由 Skills 工具加载。它指导模型定位用户指定的实际文件包、读取实时 DSL 契约、保持文件阶段输入类型和身份一致、根据校验详情修复，并将 `valid:false` 视为阻断结果。已有 Assistant 需同步新版模板并发布，更新插件不会自动改写它。

本包的 [标准 SOP 文件包](./sops/plugin.json) 包含[方案评审与冻结](./sops/design/README.md)（design）、需求到 PR（feature-pr）、缺陷修复到 PR（bugfix）、[前端预览到 PR](./sops/frontend/README.md)（frontend）和[发布与安装](./sops/release/README.md)（release）。五个组件均通过通用 SOP Tools 生成初稿并经工程校对，使用同一平台的校验、版本与调度能力。

`corepack pnpm pack:plugins` 同时产出可导入的 `loopfactory-standard-sops-1.4.0.zip`。在平台 **插件 → Agent 插件** 导入该 ZIP，或将完整目录放入获准项目后使用 SOP Tools 校验、发布；原生插件安装不会自动替资源管理员发布声明包。导入后在 **流水线模板** 中查看 `design`、`feature-pr`、`bugfix`、`frontend` 和 `release`，复制完整包到项目，使用新包名和一致的模板引用改编、校验并发布自己的 SOP。原版及既有运行保持不变。

流程保留需求、实现、独立验证、审查、人工 PR 授权和交付回执。发布模板不授权 Git push 或 PR；远端 GitHub/CI 完整业务闭环尚未验收，不自动合并、发布 npm 或部署。

当前是源码预览，使用固定平台提交构建的配对 Contracts/SDK；CI 自动构建并校验锁定摘要，不依赖人工提供下载地址。已在本地配对环境安装和运行，尚未发布到 npm；预览期间版本 PR 和 npm 发布保持关闭。参见[开发与使用说明](https://github.com/xpert-ai/loop-factory#develop)和[发布指南](https://github.com/xpert-ai/loop-factory/blob/main/docs/development/releasing.md)。

组合包包含 MIT 和 AGPL-3.0 组件，各组件沿用原许可证，见 `THIRD-PARTY-NOTICES.md`、`licenses/` 和各模块的 `LICENSE`。
