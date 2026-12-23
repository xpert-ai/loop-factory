# LoopFactory 主插件与可选适配器发布

工作区锁定 npm 正式版 `@xpert-ai/contracts` 和 `@xpert-ai/plugin-sdk` 3.44.2，插件的两个 peer 依赖均为 `^3.44.2`。文末保留早期平台集成记录。

发布清单只允许以下两个包。Changesets 按改动范围独立更新版本。同时影响两者的改动需要在同一份 changeset 中列出两个包。

| 目录 | npm 包 | 内容 |
| --- | --- | --- |
| `packages/loopfactory` | `@xpert-ai/plugin-loopfactory` | 主插件、三个内部 SOP 模块、工作台、账号和沙箱执行器 |
| `packages/loopfactory-computer` | `@xpert-ai/plugin-loopfactory-computer` | 可选的 Pro 云电脑文件交接适配器，复用宿主的 Codex Computer Runtime |

`@loopfactory/runtimes`、`@loopfactory/coding-project`、`@loopfactory/code-review`、`@loopfactory/software-delivery` 及 UI 保持私有。沙箱用户只需安装主插件。云电脑用户另按[本地软件包交付指南](../features/zh-CN/package-delivery.md)配置宿主执行器与适配器。

## 本地检查

使用根目录 `packageManager` 固定的 pnpm 和 Node 24.14.1。冻结安装直接从 npm 获取 SDK 和 Contracts。

```sh
node tools/ci-sdk.mjs
corepack pnpm install --frozen-lockfile
corepack pnpm test:release
corepack pnpm test
corepack pnpm typecheck
corepack pnpm verify
corepack pnpm pack:plugins
corepack pnpm test:archive packages/loopfactory
```

`pack:plugins` 生成两份插件归档 `xpert-ai-plugin-loopfactory-<version>.tgz`、`xpert-ai-plugin-loopfactory-computer-<version>.tgz`，以及一份 `loopfactory-standard-sops-<version>.zip`。`artifacts/manifest.json` 分别记录三者的 SHA-256。只有主插件包含内部模块、Skills 和标准 SOP 资源。需要使用标准 SOP 时，需单独导入并启用 ZIP。适配器包只包含入口脚本、包清单、说明和许可证。`test:archive` 分别在工作区外安装两份归档，并验证插件加载与卸载。

复核构建时，请固定 Node、pnpm、Info-ZIP 和配对 SDK 的版本，并比较两次构建的清单。打包命令只对 pnpm 解析后的依赖表排序，保留条件导出的匹配顺序。ZIP 使用临时副本统一文件权限和时间戳，不改动源文件。工作区依赖安装和插件运行均不加载这个打包钩子。

## GitHub Actions

- `ci.yml`：push/PR/manual，冻结安装、发布逻辑测试、业务测试（含专用 PostgreSQL 服务）、类型检查、统一插件生命周期和产物检查。
- `release.yml`：main push/manual，用 Changesets 创建版本 PR；合并版本 PR 后，完整验证、在工作区外安装并加载 archive，然后发布同一个已核验的 tarball。以 registry 返回的 SHA-512 确认完成后才创建版本 tag，允许中断后恢复确认，不盲目重发。
- 内部包不会产生独立版本 PR 或 npm 发布。工作流参考 xpert-data，任务执行仅使用 pnpm。
- 两个工作流共用 `prepare-sdk`。当前锁文件使用公开包，`preview=false`，CI 跳过预览归档构建，Release 可以进入 Changesets。

## 尚需配置的实际发布前提

1. 保持 Plugin SDK 和 Contracts 的开发依赖版本与最低 peer 版本一致。升级后运行上述检查，确认宿主可以加载插件。
2. 在 GitHub 仓库允许 Actions 创建 PR。在 npm 分别为主插件和可选适配器配置 `xpert-ai/loop-factory`、`release.yml` 的 trusted publisher。工作流使用 OIDC、provenance 和 npm CLI，不写入长期 npm token。新包若尚不能配置 trusted publisher，首次建立包名需要维护者单独执行已审核的发布操作。
3. 发布入口受 main 限制。修复分支只通过 CI 的手动触发验证，不合并 main、不发布 npm。OIDC、版本 PR 权限和实际首发仍需独立验收；旧远端失败日志不代表修复后的构建结论。

上一批整合包已完成独立安装、真实 Codex 两轮交付和 API 重启验收，见[单插件首次使用](../implementation/unified-first-use.md)。当前 schema/发布批次仅在隔离库与制品目录验证，没有更新运行服务或修改业务数据；本次源码继续面向新安装，不提供旧版本迁移。

组合包保留各组件许可证。根及新代码的 MIT 声明没有覆盖导入的 AGPL 代码；聚合包声明 MIT 与 AGPL 组件，分发时保留来源、许可证和相应源码。

## 工具链与 SDK 集成进度（2026-12-08）

CI 和 Release 固定 Node 24.14.1，使用其自带 npm 11.11.0，移除全局自升级 npm 的步骤。[npm Trusted Publishing 文档](https://docs.npmjs.com/trusted-publishers/)要求 npm ≥11.5.1、Node ≥22.14.0；当前组合满足该下限。此修复不等于远端工作流或 OIDC 已验收。

远端主线的 SDK 3.42.0 尚无本地沙箱进程、插件后台操作和私有文件契约。现在已在独立 Xpert worktree 将此前 8 个提交和已批准 P1-PROCESS-REJECTION 补丁集成到主线，并完成 SDK/API 构建、宿主与 Runner 回归、Desktop 隔离验证，以及新 SDK 下 LoopFactory 的 485 项完整测试和独立制品加载。见[主线集成回执](../implementation/main-integration.md)。

这仍是未提交源码的配对验证，不能把构建制品内的 3.42.0 版本号当作公共 npm 兼容性。公共 SDK 发布、远端 CI/OIDC 和业务服务切换待完成。
