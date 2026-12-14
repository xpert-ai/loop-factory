# 安装、入口与配置检查

[中文](../zh-CN/getting-started.md) · [English](../en/getting-started.md) · [Index](index.md)

更新于 2026-12-14。已验证的能力见[账号与执行器验收范围](accounts-runtime.md#验收范围)。

LoopFactory 对外是一个 `@xpert-ai/plugin-loopfactory` 插件，包含 Coding Project、Code Review、Software Delivery 三个内部 SOP 模块，以及共享 Runtime、账号和看板。内部包不单独安装。Project Pipeline 负责调度，Agent Invocation 负责执行生命周期。

## 使用流程

1. 管理员安装兼容宿主上的单一插件，完成 schema 检查并配置 `runtimes`。本地软件包示例使用 Codex 和 NsJail。使用 [Claude Code](../../../packages/coding-runtimes/images/nsjail-claude/README.md) 还需要在 Runner 中安装 CLI 并显式启用。
2. 初始化应用并选择主模型，发布总协调入口与 14 个场景助手。创建项目，在原生 Pipeline 页面配置对应 SOP 和角色绑定。
3. 在账号 View 保存所选 CLI 对应的个人账号，然后在 SOP 页选择“检查配置”。本地包交付需要开发、验证、正确性、安全、复核、交付六个不同的已发布助手。
4. 通过场景入口发起任务，通过看板查看进度。目录工具保持只读与导航；总 Assistant 另外配置平台的文件、流水线编写和项目任务工具，参见 [SOP 编写](sop-authoring.md)。

## 检查结果

`loopfactory_preflight` 检查当前项目权限、模板、绑定选择、角色发布、静态配置与认证来源。多个绑定需要明确选择；错误或越权的绑定不会被替换。它返回 `blocked` 或 `needs_verification`，不承诺模型额度、Runtime 授权、远端权限及实际文件能力。

专用本地包入口固定 SOP，当前项目中可调用 `loopfactory_preflight({})`；通用入口从目录枚举选择 SOP。检查配置不会自动运行任务。目录中的 `not-verified` 是执行条件尚未验证，不表示功能没有实现。

## 验收范围

单插件加载、15 个助手发布、真实入口模型检查、浏览器导航和两轮包交付已有本地验收。包入口的固定 SOP 参数和启动恢复另有 12 月 9 日记录。公共 SDK 兼容性、远端 CI 和 npm 发布须单独核验；本地配对成功不等于公开版本可安装。

## 源码与验收依据

- [Assistant suite](../../../packages/loopfactory/src/suite.ts)
- [Catalog](../../../packages/loopfactory/src/catalog.ts)
- [Preflight](../../../packages/loopfactory/src/preflight.ts)
- [Tools](../../../packages/loopfactory/src/middleware.ts)
- [Local acceptance](../../../docs/implementation/unified-first-use.md)
