# LoopFactory 单插件发布

> 状态说明（2026-12-11）：CI 改为从固定的已推送平台提交构建配对 Contracts/SDK，不再依赖预览下载地址。使用预览归档期间，Release 明确跳过版本 PR 和 npm 发布。本文末尾保留历史发布阻塞与集成回执，不作为当前状态。

只发布 `@xpert-ai/plugin-loopfactory`。`@loopfactory/runtimes`、`@loopfactory/coding-project`、`@loopfactory/code-review`、`@loopfactory/software-delivery` 及 UI 是 private 工作区包，不单独版本发布。三个 SOP 共享插件身份、配置、账号、Provider 所有权和实体命名空间。此为全新功能，不做旧插件、旧数据或旧业务兼容。

## 本地检查

使用根 packageManager 固定的 pnpm 和 Node 24.14.1（自带 npm 11.11.0）。首次安装前，在独立的干净 Xpert 检出目录准备 [固定来源](../../tools/host-sdk-source.json) 的配对归档：

```sh
node tools/prepare-host-sdk.mjs /absolute/path/to/pinned-xpert
node tools/ci-sdk.mjs
corepack pnpm install --frozen-lockfile
corepack pnpm test:release
corepack pnpm test
corepack pnpm typecheck
corepack pnpm verify
corepack pnpm pack:plugins
corepack pnpm test:archive packages/loopfactory
```

`pack:plugins` 生成一个原生插件 `artifacts/xpert-ai-plugin-loopfactory-<version>.tgz` 和一个声明式资源包 `artifacts/loopfactory-standard-sops-<version>.zip`。`artifacts/manifest.json` 分别记录两者的 SHA-256。安装原生插件后，仍需单独导入并启用 SOP 包。内部模块以编译结果复制进包，保留模块边界、装饰器元数据、前端资源、Skills 和许可证。不得发布工作区链接或开发机依赖。

复核构建时，请固定 Node、pnpm、Info-ZIP 和配对 SDK 的版本，并比较两次构建的清单。打包命令只对 pnpm 解析后的依赖表排序，保留条件导出的匹配顺序。ZIP 使用临时副本统一文件权限和时间戳，不改动源文件。工作区依赖安装和插件运行均不加载这个打包钩子。

## GitHub Actions

- `ci.yml`：push/PR/manual，冻结安装、发布逻辑测试、业务测试（含专用 PostgreSQL 服务）、类型检查、统一插件生命周期和产物检查。
- `release.yml`：main push/manual，用 Changesets 创建版本 PR；合并版本 PR 后，完整验证、在工作区外安装并加载 archive，然后发布同一个已核验的 tarball。以 registry 返回的 SHA-512 确认完成后才创建版本 tag，允许中断后恢复确认，不盲目重发。
- 内部包不会产生独立版本 PR 或 npm 发布。工作流参考 xpert-data，任务执行仅使用 pnpm。
- 两个工作流共用 `prepare-sdk` action：检出固定平台提交，按上游锁文件安装，用上游现有构建目标生成 Contracts/SDK，再打包。LoopFactory 自身仍使用 pnpm 递归构建，不引入 Nx。
- SDK 缓存按操作系统、架构、来源/构建脚本及本仓锁文件隔离；命中缓存也必须通过锁文件 SHA-512 校验。配对归档不入库、不上传为公开发行制品，也不更新现有业务环境。

## 尚需配置的实际发布前提

1. **配对 SDK 仍是源码预览。** 来源为 `xpert-ai/xpert@4b714bb53db7dff52e7250f01118d2574cd466ac`，构建归档保留上游 3.42.0 版本，不冒充公开包。此前本机更新的 SDK 安装与旧 3.40.0 锁定归档不一致；现在使用两个重新构建、固定摘要的归档。公开 3.43.0 尚缺 Provider 交付恢复接口，不能直接替换。
2. **正式发布前升级到已经公开且通过测试的 SDK/Contracts**，移除配对文件依赖及 Contracts override，更新并验证最小 peer 范围。`publish.mjs` 继续拒绝 file SDK；Release 只在不再依赖预览归档后进入 Changesets，不能把预览 CI 成功当作 npm 发布授权。
3. 在 GitHub 仓库允许 Actions 创建 PR。在 npm 为 `@xpert-ai/plugin-loopfactory` 配置 `xpert-ai/loop-factory`、`release.yml` 的 trusted publisher。工作流使用 OIDC、provenance 和 npm CLI，不写入长期 npm token。新包若尚不能配置 trusted publisher，首次建立包名需要维护者单独执行已审核的发布操作。
4. 发布入口受 main 限制。修复分支只通过 CI 的手动触发验证，不合并 main、不发布 npm。OIDC、版本 PR 权限和实际首发仍需独立验收；旧远端失败日志不代表修复后的构建结论。

上一批整合包已完成独立安装、真实 Codex 两轮交付和 API 重启验收，见[单插件首次使用](../implementation/unified-first-use.md)。当前 schema/发布批次仅在隔离库与制品目录验证，没有更新运行服务或修改业务数据；本次源码继续面向新安装，不提供旧版本迁移。

组合包保留各组件许可证。根及新代码的 MIT 声明没有覆盖导入的 AGPL 代码；聚合包声明 MIT 与 AGPL 组件，分发时保留来源、许可证和相应源码。

## 工具链与 SDK 集成进度（2026-12-08）

CI 和 Release 固定 Node 24.14.1，使用其自带 npm 11.11.0，移除全局自升级 npm 的步骤。[npm Trusted Publishing 文档](https://docs.npmjs.com/trusted-publishers/)要求 npm ≥11.5.1、Node ≥22.14.0；当前组合满足该下限。此修复不等于远端工作流或 OIDC 已验收。

远端主线的 SDK 3.42.0 尚无本地沙箱进程、插件后台操作和私有文件契约。现在已在独立 Xpert worktree 将此前 8 个提交和已批准 P1-PROCESS-REJECTION 补丁集成到主线，并完成 SDK/API 构建、宿主与 Runner 回归、Desktop 隔离验证，以及新 SDK 下 LoopFactory 的 485 项完整测试和独立制品加载。见[主线集成回执](../implementation/main-integration.md)。

这仍是未提交源码的配对验证，不能把构建制品内的 3.42.0 版本号当作公共 npm 兼容性。公共 SDK 发布、远端 CI/OIDC 和业务服务切换待完成。
