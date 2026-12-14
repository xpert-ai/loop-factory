# 账号与 Coding Runtime

[中文](../zh-CN/accounts-runtime.md) · [English](../en/accounts-runtime.md) · [Index](index.md)

更新于 2026-12-14。已验证的能力见[账号与执行器验收范围](accounts-runtime.md#验收范围)。

## 登录与多账号

账号属于当前租户、组织和用户，保存在 LoopFactory 的受保护存储中。账号 View 支持新增命名账号、设备登录、API Key 配置、查看登录进度、取消登录、改名、选择默认账号及退出。新增账号保留已有账号；仅已保存的可用账号可设为默认。账号已保存不代表供应商额度充足。

账号页支持英语、简体中文和繁体中文。Claude Code 未启用时仍可配置密钥，页面会提示需由管理员启用执行器。每个 Agent 分别选择默认账号。Claude Code 仅支持 Anthropic API Key。Codex 支持 API Key 或设备登录。

设备登录在独立受管沙箱操作中执行，刷新页面观察原操作，不重复登录。每个新 Invocation 固定启动时的账号，切换默认只影响后续执行。同一账号同时只允许一个程序持有刷新状态；取消任务保留账号。退出先阻止新使用，再通过原执行生命周期确认停止和清理。

## 文件执行与恢复

`loopfactory-codex` 和 `loopfactory-claude` 均通过宿主 Runtime Provider 运行 CLI，使用 `task.md`、`report.md` 和 `result.json` 交接。Codex 额外写入 `last-message.md`。Agent 自主选择实现、测试和修复方法。凭据使用进程私有附件，不写进 Project Files。两个 CLI 使用临时主目录和临时文件目录。Claude 使用独立配置目录，不继承宿主 CLI 凭据。CLI 同一进程树中的代码仍可能读取该执行的凭据。

如果启动请求中断且无法确认执行结果，任务会保留 `unknown` 状态。原账号继续由该任务占用。请恢复原 Runner 的连接，再查看或取消原任务。切换默认账号只会影响新任务。不要重复提交同一份工作。

恢复时，系统会核对原执行、环境和进程。Runner 已经确认未启动或进程已退出时，系统会使用这份回执处理结果。取消时，仅凭账号占用记录缺失无法确认任务已停止。若原运行环境永久丢失且无法确认进程已停止，账号可能一直处于占用状态。系统不会自动重放、切换执行环境或改用宿主 Shell。进程退出、助手报告、任务进入审查和平台正式接受各有独立的判断依据。

文件交付中断后，恢复操作会按原执行记录核对已读取文件的大小和 SHA-256。新建的 Artifact 版本还会保存整批文件的摘要。出现 `delivery_source_changed` 表示文件内容或交付清单不一致。请还原原始文件后重试交付，已匹配的版本会直接复用。旧版本没有整批摘要，只能按已有证据核对。

## 扩展

独立适配器使用公开 `@xpert-ai/plugin-loopfactory/contracts` 和 `/extensions`，贡献认证来源状态、文件交接和管理入口，执行仍走宿主 Runtime Provider。外部凭据留在原来源。未知合成来源已通过契约验证。个人 Runner、Pro Docker 和 Cloud Computer 适配仍是计划。

## 验收范围

[Claude Code](../../../packages/coding-runtimes/images/nsjail-claude/README.md) 默认关闭。独立 NsJail 中的 Linux ARM64 CLI 通过测试适配器连接模拟接口。测试覆盖取消、缺失报告、启动回执丢失和在请求期间移除临时运行环境。环境丢失后，重复取消仍保留原账号占用，未再次启动 CLI。真实模型访问和 Xpert 端到端交付仍待验收。

临时 PostgreSQL 测试覆盖 8 个执行器竞争同一账号、跨租户和用户隔离、切换默认账号以及清理回执丢失后的恢复。Codex 已有本地真实设备登录、跨任务复用、API 重启和取消记录。真实供应商令牌轮换、真实退出、跨用户撤权和共享 Runner 故障仍需单独验收。

## 源码与验收依据

- [Claude Code Provider](../../../packages/coding-runtimes/src/claude.ts)
- [Codex Provider](../../../packages/coding-runtimes/src/codex.ts)
- [Account service](../../../packages/coding-runtimes/src/accounts/service.ts)
- [Account View](../../../packages/coding-runtimes/src/accounts/view.ts)
- [Multiple-account acceptance](../../../docs/implementation/multiple-coding-accounts.md)
- [Runtime acceptance](../../../docs/implementation/m3a-runtime-accounts.md)
- [Extension contract](../../../docs/plans/runtime-auth-extension-design.md)
