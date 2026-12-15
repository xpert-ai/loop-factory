# LoopFactory 开发交接

2026-12-15 · [文档目录](../README.md) · [SOP 操作单](../acceptance/sop-walkthrough.zh-CN.md) · [验收边界](../acceptance/sop-1.4.0.md)

**下一项是验证目标组织真正导入了五个标准模板。** 最后一次检查的本地库仍只有 `loopfactory-standard-sops@1.0.0` 的一个模板。已验证的 `1.4.0` ZIP 含五个模板。换环境后先查该组织的插件详情，再决定是否上传。安装原生插件、导入 SOP、配置项目和启动实例是四个独立步骤。

## 选对代码

| 仓库 | 开发分支 | 本轮已合入内容 |
| --- | --- | --- |
| [LoopFactory](https://github.com/xpert-ai/loop-factory) | `main` | [代码基线 477185f](https://github.com/xpert-ai/loop-factory/commit/477185fee86f24bebed68683957191c0ff52a593) 含五项标准 SOP、编写 Skill、交付下载和打包改动 |
| [Xpert](https://github.com/xpert-ai/xpert) | `develop` | [#1490](https://github.com/xpert-ai/xpert/pull/1490) 和 [#1502](https://github.com/xpert-ai/xpert/pull/1502) 已合并，涵盖模板管理、平台工具、三语表单、交付和测试 |
| [chatkit-js](https://github.com/xpert-ai/chatkit-js) | `develop` | [7928e1c6](https://github.com/xpert-ai/chatkit-js/commit/7928e1c660adc7199bb0ba7fc0558e6473607f53) 包含工作台标签和资源卡片操作的繁体文案 |

只改 SOP 或 Skill 时从 LoopFactory 开始。联调宿主时另外检出 Xpert 的 `develop`。修改 ChatKit 才需要单独检出其源码。核对运行实例实际加载的插件、助手和前端依赖版本，远端合并后仍需按环境部署。

## 在新目录恢复开发

准备 Git、Node.js 24.14.1、Corepack、Info-ZIP 的 `zip` 命令。仓库通过 [package.json](../../package.json) 固定 pnpm 11.15.1。下列命令从空的父目录开始，后续均在仓库根目录运行。

```sh
git clone --branch main https://github.com/xpert-ai/loop-factory.git
cd loop-factory
corepack enable
corepack pnpm --version
node tools/prepare-host-sdk.mjs --source
```

### 准备两份预览依赖

工作区安装前需要 `artifacts/host-sdk/` 下的 Contracts 和 Plugin SDK。两者来自[固定源码](../../tools/host-sdk-source.json)和[多语言补丁](../../tools/host-sdk-i18n.patch)，均保留上游版本 3.42.0。选择一种方式准备。

**有经核对的换机包**　若换机包位于仓库上一级，在全新检出目录解压。这里只包含构建制品和清单。先用系统提供的 SHA-256 工具核对归档摘要，应为 `490552cd341f64d926e3e4cba0ed81549aff33f780ad3f0b4a6d66dacfbaba61`。已有 `artifacts/` 时先核对本地文件，避免覆盖其他版本。

```sh
tar -xzf ../loopfactory-477185f-artifacts.tar.gz
node tools/ci-sdk.mjs
```

**从源码重建**　另取一份干净的 Xpert 源码用于构建。脚本在临时副本中应用补丁。开发中的 Xpert 工作树和 SDK 固定版本各自独立。

```sh
pin=$(node -p "require('./tools/host-sdk-source.json').commit")
git clone --no-checkout https://github.com/xpert-ai/xpert.git .host-sdk-source
git -C .host-sdk-source checkout --detach "$pin"
node tools/prepare-host-sdk.mjs .host-sdk-source
node tools/ci-sdk.mjs
```

**已知阻塞**　基线 `477185f` 的 [CI](https://github.com/xpert-ai/loop-factory/actions/runs/49441463697) 和 [Release](https://github.com/xpert-ai/loop-factory/actions/runs/49441463765) 在 Linux 准备预览依赖时报告 `xpert-ai-contracts-3.42.0.tgz` 的 SHA-512 与锁文件不符。本地配对归档通过校验。若重建遇到同一问题，先使用校验通过的归档恢复开发。后续应比对两边的打包文件清单、内容与元数据，保留锁文件校验。原因尚未定位。

### 构建和校验

确认 `node tools/ci-sdk.mjs` 验过两份归档，再继续。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm test:release
corepack pnpm build
corepack pnpm verify
corepack pnpm pack:plugins
corepack pnpm test:archive packages/loopfactory
```

完整回归另跑 `corepack pnpm test` 和 `corepack pnpm typecheck`。需要 PostgreSQL 的测试使用独立测试库，变量及检查步骤见 [CI 配置](../../.github/workflows/ci.yml)。依赖缓存、数据库、组织、模型、凭据、沙箱和运行会话都要在目标环境单独准备。构建制品和本地回执留在 Git 之外。预览 SDK 期间 npm 发布关闭，详见[发布指南](releasing.md)。

### 只需验收标准模板时

若已有兼容宿主与校验过的制品，可以跳过本地编译。通过 `artifacts/manifest.json` 核对包名、版本和 SHA-256。

| 制品 | 用途 |
| --- | --- |
| `artifacts/xpert-ai-plugin-loopfactory-0.1.0.tgz` | 原生插件，按[安装与配置指南](../features/zh-CN/getting-started.md)确认组织应用、总助手、模型和权限 |
| `artifacts/loopfactory-standard-sops-1.4.0.zip` | 在目标组织的「插件 → Agent 插件」中导入，保留历史版本与配置 |

1. 按[操作单](../acceptance/sop-walkthrough.zh-CN.md)第 01 步刷新后核对 `feature-pr@1.1.0` 以及 `bugfix`、`design`、`frontend`、`release` 各自的 `1.0.0`。若缺项，先查当前资源范围、导入诊断和权限。
2. 第 02 至 05 步新建隔离编码项目，确认总助手能发现真实目录，切换简中、繁中和英语，以一条需求生成并校验独立 SOP 草稿。
3. 按验收目标继续发布、配置和试运行。真实外部 PR、评论、合并、部署及安装需要对应授权。遇到结果不明时先查询原请求，避免重复产生外部操作。

## 从哪里修改

- [标准模板清单](../../packages/loopfactory/sops/plugin.json)列出组件和入口。根目录是 `feature-pr`，其余四项在子目录。解析各组件的流水线、表单和阶段说明路径时，统一相对包根目录定位。变更时同步核对声明、表单、图、实际绑定的阶段说明与版本摘要，已发布版本保持不可变。
- [SOP Authoring Skill](../../packages/loopfactory/skill-packages/sop-authoring/SKILL.md)是编写指导的源文件。构建后才生成 `skills/`。需要改进单轮修复时先调整指导，沿用平台真实诊断，保留[目录中间件](../../packages/loopfactory/src/middleware.ts)原有职责。
- [协调助手模板](../../packages/loopfactory/src/template.ts)在本基线为 `12.0.0`。升级后核对已发布助手实例的 Skill、可用工具和实际读取内容。仅安装新模板不会替换既有实例。
- [SOP 功能文档](../features/zh-CN/sop-authoring.md)解释 `AgentPipelineTemplate`、`AgentPipelineTemplateReference` 与项目配置的关系。平台负责[声明、校验和绑定](https://github.com/xpert-ai/xpert/blob/f1e2fc33aab5940aa5fa73d111f665bc5e92a120/docs/zh-Hans/guides/project-pipelines/declarative-authoring.mdx)以及[事件与交付](https://github.com/xpert-ai/xpert/blob/f1e2fc33aab5940aa5fa73d111f665bc5e92a120/docs/zh-Hans/guides/project-pipelines/events-and-delivery.mdx)。

历史工作树、阶段审批和早期失败记录见[文档索引](../README.md)。旧记录中的路径仅表示当时的分支来源，无需复建旧目录或重复应用补丁。
