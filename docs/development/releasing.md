# LoopFactory 单插件发布

> 状态说明（2026-12-09）：下文包含历史发布阻塞与集成回执；远端状态本次未复核。当前工程待办见[剩余清单](../plans/2026-12-09-remaining-work.md)，业务服务后续切换见[集成回执](../implementation/main-integration.md)和 [P8 验收](../acceptance/p8-events-20261209.md)。

只发布 `@xpert-ai/plugin-loopfactory`。`@loopfactory/runtimes`、`@loopfactory/coding-project`、`@loopfactory/code-review`、`@loopfactory/software-delivery` 及 UI 是 private 工作区包，不单独版本发布。三个 SOP 共享插件身份、配置、账号、Provider 所有权和实体命名空间。此为全新功能，不做旧插件、旧数据或旧业务兼容。

## 本地检查

使用根 packageManager 固定的 pnpm 和 Node 24.14.1（自带 npm 11.11.0）：

```sh
corepack pnpm test:release
corepack pnpm test
corepack pnpm typecheck
corepack pnpm verify
corepack pnpm pack:plugins
corepack pnpm test:archive /absolute/path/to/compatible-xpert
```

产物只有一个 `artifacts/xpert-ai-plugin-loopfactory-<version>.tgz`，另有 SHA-256 manifest。内部模块以编译结果复制进包，保留模块边界、装饰器元数据、前端资源、Skills 和许可证。不得发布工作区链接或开发机依赖。

## GitHub Actions

- `ci.yml`：push/PR/manual，冻结安装、发布逻辑测试、业务测试（含专用 PostgreSQL 服务）、类型检查、统一插件生命周期和产物检查。
- `release.yml`：main push/manual，用 Changesets 创建版本 PR；合并版本 PR 后，完整验证、在工作区外安装并加载 archive，然后发布同一个已核验的 tarball。以 registry 返回的 SHA-512 确认完成后才创建版本 tag，允许中断后恢复确认，不盲目重发。
- 内部包不会产生独立版本 PR 或 npm 发布。工作流参考 xpert-data，任务执行仅使用 pnpm。

## 尚需配置的实际发布前提

1. **配对 SDK 当前未公开发布。** 两个开发包仍引用忽略的本地 SDK archive。干净 CI 需要仓库变量 `LOOPFACTORY_PREVIEW_SDK_URL` 指向相同构建产物的 HTTPS 地址；脚本验证锁文件中的 SHA-512，缺失或不匹配会失败。此变量不会解除 npm 发布限制。不要提交 SDK 构建包。
2. **正式发布前升级到已经公开且通过测试的 SDK**，更新开发依赖和 public package 的最小 peer 范围。`publish.mjs` 拒绝 file SDK 或与测试版本不一致的最小 peer 声明，不能把本地预览成功当作公共宿主兼容性。
3. 在 GitHub 仓库允许 Actions 创建 PR。在 npm 为 `@xpert-ai/plugin-loopfactory` 配置 `xpert-ai/loop-factory`、`release.yml` 的 trusted publisher。工作流使用 OIDC、provenance 和 npm CLI，不写入长期 npm token。新包若尚不能配置 trusted publisher，首次建立包名需要维护者单独执行已审核的发布操作。
4. 发布入口受 main 限制。源码已于 2026-12-08 以 `bd51664` 提交并推送至 `origin/main`，未执行 npm 发布。首次远端 CI 因缺少预览 SDK 下载地址失败，Release 在 npm 升级步骤报缺少 `promise-retry`；详情和后续事项见[剩余工作盘点](../plans/2026-12-08-remaining-work.md)。发布所需远端配置尚未实际验收。

上一批整合包已完成独立安装、真实 Codex 两轮交付和 API 重启验收，见[单插件首次使用](../implementation/unified-first-use.md)。当前 schema/发布批次仅在隔离库与制品目录验证，没有更新运行服务或修改业务数据；本次源码继续面向新安装，不提供旧版本迁移。

组合包保留各组件许可证。根及新代码的 MIT 声明没有覆盖导入的 AGPL 代码；聚合包声明 MIT 与 AGPL 组件，分发时保留来源、许可证和相应源码。

## 工具链与 SDK 集成进度（2026-12-08）

CI 和 Release 固定 Node 24.14.1，使用其自带 npm 11.11.0，移除全局自升级 npm 的步骤。[npm Trusted Publishing 文档](https://docs.npmjs.com/trusted-publishers/)要求 npm ≥11.5.1、Node ≥22.14.0；当前组合满足该下限。此修复不等于远端工作流或 OIDC 已验收。

远端主线的 SDK 3.42.0 尚无本地沙箱进程、插件后台操作和私有文件契约。现在已在独立 Xpert worktree 将此前 8 个提交和已批准 P1-PROCESS-REJECTION 补丁集成到主线，并完成 SDK/API 构建、宿主与 Runner 回归、Desktop 隔离验证，以及新 SDK 下 LoopFactory 的 485 项完整测试和独立制品加载。见[主线集成回执](../implementation/main-integration.md)。

这仍是未提交源码的配对验证，不能把构建制品内的 3.42.0 版本号当作公共 npm 兼容性。公共 SDK 发布、远端 CI/OIDC 和业务服务切换待完成。
