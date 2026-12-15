# 第六批 A：工作区与共享开发基础

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

所属代码仓库：**LoopFactory**，路径 `loop-factory/`。基线 `5f436515072fe46a0129780bf00d6032816e126c`（原有 LICENSE 的 initial commit）。

状态：用户随后要求除 docs 外全部整体暂存，原 6A 独立暂存方案已撤销。本文保留的是原 68 文件快照的审查和验证记录，不代表当前整仓暂存范围已通过验证。当前状态以 Git index 为准；未提交、未推送。没有 Xpert 代码混入本批。上一批 Xpert 已提交为 `b6a7e1e93c549d8c22ecde1f68f7e40464bf90be`，批准 blob 一致。

## 批次拆分与范围

原第 6 批按可独立构建的边界拆分。本批先加入 pnpm/Nx 工作区、共享 UI 和开发期生命周期验证工具；插件发现、配对宿主 SDK、完整插件打包/验证工具留在 6B 或对应消费插件批次。场景插件、账号、Runtime、业务 SOP、品牌资产和产品入口均未暂存。

本批 12 个工作区/来源文件、48 个共享 UI 文件、8 个 harness 文件。6,651 行来自冻结锁文件；UI 为上游源码导入，不是本轮重写组件。

- 根包保持 private，固定 Node 最低版本和 Corepack pnpm 版本；本批根命令仅 build、test、typecheck 和 changeset。
- 两个工作区包保留名称并保持 private：`@xpert-ai/plugin-shadcn-ui`、`plugin-dev-harness`。
- 暂存锁文件只对应根工作区及这两个包，不包含 Coding Runtime 的本地 SDK file dependency。工作区中的完整锁文件仍保留。
- 忽略 node_modules、dist、缓存、环境文件和本机制品。没有打包/发布/部署副作用，也没有修改平台数据库或账号。

## 上游来源和许可

共享 UI 的 47 个上游文件与 `xpert-plugins@79ce69fd12805ff4b4fc876e6c39a05d06f7a71a` 逐字一致。另加入该上游根目录的原始 AGPL-3.0 LICENSE，内容也逐字核对一致，因此本批 UI 目录共 48 个文件。

Harness 来自 `xpert-data@6fff00f22b21ae779fa336c200ff965780310555`。保留原 MIT LICENSE 和 TypeORM mock；已有改动为通过 SDK 的 StrategyBus 补齐开发容器依赖，本轮补充生命周期失败处理、测试入口和适用于本仓库的 README。原 README 中其他仓库的表格/浏览器验证脚本不属于本工具，已替换为实际可运行的用法和边界。

来源 commit、原目录、导入文件数和历史记录随本批提交。sources.json 的 files 表示上游导入时的数量，不是后续增加测试或许可证后的目录数量。根 LICENSE 未修改；没有变更包发布所有权或把 AGPL 源码改为 MIT。

## 审查中修正的验收误报

新增测试先在原 harness 上复现 6 项失败（原 11 项中的 5 项通过）。原实现的问题是：

1. onPluginDestroy、onStop、Nest 关闭失败仅打印警告，CLI 仍以 0 退出，而且成功消息在清理前就打印。
2. 在 onInit/onStart 之后才保存模块实例，前面抛错时会漏掉 onPluginDestroy。

现在提前取得已创建模块，依次尝试销毁插件、停止插件和关闭 Nest；收集清理错误并保留原启动错误。所有步骤成功才打印成功，否则退出码为 1。Nest 创建使用 abortOnError: false，让依赖注入失败进入错误报告和可执行的清理步骤。增加依赖注入失败用例后共 12 项。

影响限于**开发验证**：以前被吞掉的生命周期异常现在会使验证失败，不改变已部署插件、Xpert 调度或业务执行。默认 mock 仍是依赖加载夹具；它们不能证明真实权限、数据库、队列或沙箱正确。Harness 直接执行受信任插件代码，不构成运行隔离。

## 独立暂存快照验证

从本批文件构造独立源码目录，并在验证前逐字对照 Git index；没有复用工作区 node_modules、dist 或本地 SDK 压缩包。使用 Node 22.22.2 / pnpm 11.15.1，冻结安装成功，535 个安装包来自现有 pnpm 缓存，没有下载。基础锁中的包版本来自已有完整锁，没有新增包版本。

- `corepack pnpm install --frozen-lockfile` 通过。
- 两个包的 `build`、`typecheck` 和 `test` Nx targets 通过，验证时禁用 daemon 和任务缓存。
- Harness 的 12 项真实子进程测试全部通过，无跳过：ESM/CommonJS 导出、配置拒绝、默认 mock、Nest 注入失败、启动/关闭各钩子失败、复合错误保留和后续清理。
- UI 的 Vite 构建、声明生成和 TypeScript 检查通过；没有修改 UI 源码，本轮不宣称浏览器交互或视觉验收。
- 暂存 diff、代码文件行数、来源/许可证一致性检查通过。代码文件均未超过 1,000 行。测试后再次比对源文件和暂存 blob；临时目录随后清理。

本仓库没有配置提交钩子，以上检查已直接执行。精确暂存 blob、工作区完整文件摘要与日志保存在本机 staging-batch-06a 回执，不提交到仓库。

## 原分批暂存方案（已撤销）

`package.json`、`pnpm-lock.yaml`、`README.md`、`NOTICE.md`、`docs/migration/sources.json` 的 index 是基础批次版本，工作区仍保留完整实现版本。其余 63 个暂存文件与工作区一致。

这是依赖拆分，不是丢弃后续代码。审核以 `git diff --cached` 为准；批准后仅提交当前 index，不能重新对这五个文件执行整文件 git add，也不能使用 git add -A。下一批再逐步纳入对应根命令、依赖、来源和说明。

## 保留的限制与下一批

本批只能证明共享基础可独立安装、构建和测试。完整 Runtime preview 仍使用未发布接口及本地 SDK 产物；其产物生成、dist 新鲜度、源码来源、锁文件一致性和完整插件归档加载需要在后续批次验证。本批没有重新部署服务或运行真实业务流水线，也没有把现有本地环境切换成这个基础快照。

下一批继续审查通用插件工具和配对 SDK/打包接线，并按与实际消费插件的依赖拆分。建议本批提交标题：`chore(workspace): establish shared UI and plugin development foundation`。

## 原 6A 验证快照文件清单

以下路径全部属于 LoopFactory 仓库，相对 `loop-factory/`。本审核说明和总计划本身仍留在后续文档批次。

- `.changeset/config.json`
- `.gitignore`
- `NOTICE.md`
- `README.md`
- `docs/development/workspace-foundation.md`
- `docs/migration/plugin-dev-harness-history.txt`
- `docs/migration/shadcn-ui-history.txt`
- `docs/migration/sources.json`
- `nx.json`
- `package.json`
- `packages/shadcn-ui/CHANGELOG.md`
- `packages/shadcn-ui/LICENSE`
- `packages/shadcn-ui/README.md`
- `packages/shadcn-ui/components.json`
- `packages/shadcn-ui/package.json`
- `packages/shadcn-ui/src/build.ts`
- `packages/shadcn-ui/src/components/ui/alert-dialog.tsx`
- `packages/shadcn-ui/src/components/ui/avatar.tsx`
- `packages/shadcn-ui/src/components/ui/badge.tsx`
- `packages/shadcn-ui/src/components/ui/button.tsx`
- `packages/shadcn-ui/src/components/ui/card.tsx`
- `packages/shadcn-ui/src/components/ui/checkbox.tsx`
- `packages/shadcn-ui/src/components/ui/collapsible.tsx`
- `packages/shadcn-ui/src/components/ui/command.tsx`
- `packages/shadcn-ui/src/components/ui/context-menu.tsx`
- `packages/shadcn-ui/src/components/ui/dialog.tsx`
- `packages/shadcn-ui/src/components/ui/dropdown-menu.tsx`
- `packages/shadcn-ui/src/components/ui/hover-card.tsx`
- `packages/shadcn-ui/src/components/ui/input-group.tsx`
- `packages/shadcn-ui/src/components/ui/input.tsx`
- `packages/shadcn-ui/src/components/ui/label.tsx`
- `packages/shadcn-ui/src/components/ui/popover.tsx`
- `packages/shadcn-ui/src/components/ui/progress.tsx`
- `packages/shadcn-ui/src/components/ui/resizable.tsx`
- `packages/shadcn-ui/src/components/ui/scroll-area.tsx`
- `packages/shadcn-ui/src/components/ui/select.tsx`
- `packages/shadcn-ui/src/components/ui/separator.tsx`
- `packages/shadcn-ui/src/components/ui/sheet.tsx`
- `packages/shadcn-ui/src/components/ui/sidebar.tsx`
- `packages/shadcn-ui/src/components/ui/skeleton.tsx`
- `packages/shadcn-ui/src/components/ui/slider.tsx`
- `packages/shadcn-ui/src/components/ui/switch.tsx`
- `packages/shadcn-ui/src/components/ui/table.tsx`
- `packages/shadcn-ui/src/components/ui/tabs.tsx`
- `packages/shadcn-ui/src/components/ui/textarea.tsx`
- `packages/shadcn-ui/src/components/ui/toggle-group.tsx`
- `packages/shadcn-ui/src/components/ui/toggle.tsx`
- `packages/shadcn-ui/src/components/ui/tooltip.tsx`
- `packages/shadcn-ui/src/hooks/use-mobile.ts`
- `packages/shadcn-ui/src/i18n.tsx`
- `packages/shadcn-ui/src/icons.ts`
- `packages/shadcn-ui/src/index.ts`
- `packages/shadcn-ui/src/lib/utils.ts`
- `packages/shadcn-ui/src/style.css`
- `packages/shadcn-ui/src/theme.ts`
- `packages/shadcn-ui/tsconfig.json`
- `packages/shadcn-ui/tsconfig.lib.json`
- `packages/shadcn-ui/vite.config.ts`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`
- `tools/plugin-dev-harness/LICENSE`
- `tools/plugin-dev-harness/README.md`
- `tools/plugin-dev-harness/package.json`
- `tools/plugin-dev-harness/src/index.ts`
- `tools/plugin-dev-harness/src/typeorm-mock.ts`
- `tools/plugin-dev-harness/test/lifecycle.test.mjs`
- `tools/plugin-dev-harness/tsconfig.json`
- `tools/plugin-dev-harness/tsconfig.lib.json`
