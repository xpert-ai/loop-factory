# LoopFactory

> [中文指南](docs/features/zh-CN/index.md) · [English guide](docs/features/en/index.md) · [文档目录](docs/README.md) · [开发交接](docs/development/handoff.md)

**基于 Xpert 的开源 Coding SOP：让 Coding Agent 实现需求，通过独立验证与代码审查，交付可检查的软件。**

[English](README.md) · [快速开始](#运行第一条流水线) · [工作原理](#工作原理) · [本地开发](#本地开发) · [品牌资源](assets/branding/README.md)

在同一个 Project 中完成实现、测试、审查与交付。Coding Agent 负责执行，独立角色助手检查证据，**Xpert Project Pipeline** 负责调度、人工决策与运行历史。

![LoopFactory：从需求出发，通过编码、验证与审查，交付软件和文件证据](assets/branding/readme.zh-CN.svg)

本仓库只发布一个完整插件 **`@xpert-ai/plugin-loopfactory`**，内含共享工作台、Coding Agent 执行器和账号，以及 **Coding Project、Code Review、Software Delivery** 三个 SOP 模块。Xpert Platform 提供身份认证、项目权限、文件、Agent Invocation 和流程编排引擎。

**当前为开发预览。** Codex + NsJail 的本地软件包流程已在配对开发宿主完成成功交付与返工验证；完整异常场景仍在验收，目录可见不等于实际执行条件已经验证。统一插件尚未发布，当前使用源码构建；内部模块均为 private，不单独安装或发布。详见[宿主要求与当前边界](#宿主要求与当前边界)。

## 可以做什么

- **交付本地软件包**：提出范围明确的需求，委派 Codex 实现，独立验证固定软件包、审查源码，导出原始包与证据。
- **编排代码审查**：对不可变的本地 Git 快照或 GitHub PR，分别进行正确性、安全审查和问题复核；通过审查工作台查看发现并控制外部提交。
- **管理项目交付**：使用 Software Delivery 和 Coding Project SOP，连接已配置的仓库、CI、审批与交付目标。这些场景需要额外的集成和执行环境。
- **统一查看运行情况**：浏览有权访问的项目和 SOP，查看原生运行记录，进入对应项目流水线。目录工具保持只读；总 Assistant 可以编写 SOP 文件，通过平台工具发布、配置和启动获准流水线。
- **复用 Coding Agent 账号**：在专用 View 中管理具名的 Codex 和 Claude Code 账号，分别设置默认账号。同一租户、组织和用户范围内的新调用复用默认账号，运行中的任务保留原账号。

## 为什么基于 Xpert

**复用一套流水线引擎。** SOP 模块定义角色、交接与路由，平台负责调度、轮次、执行身份、取消和恢复，进度与项目的历史、权限保持一致。

**通过文件交接工作。** 需求、候选清单、测试输出、审查证据和交付回执保存在授权项目文件中。Agent 自主选择实现与验证方式，插件校验归属、版本和文件完整性。

**执行方式与业务解耦。** Coding CLI 协议由 Runtime Provider 适配，NsJail 提供首个隔离执行环境，并保持独立于 Coding 业务规则。公开扩展契约为后续执行环境与认证来源适配留出入口。

LoopFactory 借鉴 LoopForge 的角色与 SOP 组织方式，应用层建立在 Xpert 现有 Project Pipeline 之上。

## 运行第一条流水线

建议从**本地软件包交付**开始：它可以验证完整 Coding 流程，无需配置远端仓库或发布软件包。当前预览需要管理员先准备环境，再交给最终用户运行。

1. **准备兼容的 Xpert 宿主。** 宿主需要支持 Project Pipeline、Agent Runtime Provider、按授权范围使用的沙箱进程、进程私有文件和后台账号操作。按[本地开发](#本地开发)准备配对 SDK，构建 [Codex 沙箱镜像](packages/coding-runtimes/images/nsjail-codex/README.md)，并从沙箱内部验证模型与登录服务的网络连接。
2. **构建并安装一个插件**：`@xpert-ai/plugin-loopfactory`。统一安装会注册工作台、账号、Runtime、三个 SOP 的工具、Views、项目类型与角色模板；使用宿主的系统插件安装流程。
3. **配置模型与 Coding 账号。** 使用可用模型初始化 LoopFactory 助手。在服务端受保护的环境中配置并持久保存 `LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY`，值为 Base64 编码的 32 字节密钥。在 **Coding Agent 账号** View 新增账号，完成 Codex 设备登录或填写 API Key，再将就绪账号设为默认。详见[执行器指南](packages/coding-runtimes/README.md)。
4. **初始化角色套件并创建 Coding Project。** 原生应用初始化流程使用所选模型发布总协调入口及 14 个独立场景助手。参见[首次使用与配置检查](docs/implementation/unified-first-use.md)。
5. **配置项目流水线。** 将 `loopfactory.package-local@1.0.0` 绑定到六个不同的执行助手：开发、验证、正确性审查、安全审查、问题复核、交付。先在 SOP 工作台执行“检查配置”，核实真实绑定、已发布角色和账号来源。场景入口助手负责发起和查询 Case。[SOP 说明](docs/features/zh-CN/package-delivery.md)提供绑定与文件契约细节。
6. **在该项目的本地包入口助手中提交需求**，然后查看原生 Pipeline 进度。在项目文件中检查独立报告和交付包。若流程要求返工，显式提交完整的修订需求，进入新的轮次。

示例需求：

> 创建一个名为 `manual-clamp` 的无依赖 npm 包，导出 `clamp(value, min, max)`。提供边界值与非法区间测试、包含使用示例的 README，以及可本地安装的软件包。使用本地软件包流水线完成独立验证和代码审查，将软件包与证据交付到当前项目。

进程完成只是结果的一部分。接受软件前，请检查测试、具有依据的审查发现和交付回执。本 SOP 导出本地软件包，不会推送代码、发布到 npm 或授予平台正式验收状态。

如果只需要代码审查，创建 **Code Review Project**，导入不可变 Git 快照或选择有权访问的 GitHub PR，按 [Code Review 指南](packages/code-review/README.md)操作。

## 仓库结构

| 包 | 职责 | 包名 |
| --- | --- | --- |
| [loopfactory](packages/loopfactory) | SOP 目录、统一入口助手、运行看板 | `@xpert-ai/plugin-loopfactory` |
| [coding-runtimes](packages/coding-runtimes) | Codex 和 Claude Code Runtime Provider、账号存储与管理 View、扩展契约 | `@loopfactory/runtimes (private)` |
| [coding-project](packages/coding-project) | Coding Project 类型、本地软件包 SOP、文件协调助手及受控交付场景 | `@loopfactory/coding-project (private)` |
| [code-review](packages/code-review) | 本地/GitHub 审查、独立审查角色、问题与审查工作台 | `@loopfactory/code-review (private)` |
| [software-delivery](packages/software-delivery) | 仓库交付、审批、CI 与发布证据流程 | `@loopfactory/software-delivery (private)` |
| [shadcn-ui](packages/shadcn-ui) | 共享 UI、主题与多语言组件 | 内部包 |
| [plugin-dev-harness](tools/plugin-dev-harness) | 插件生命周期与打包验证 | 开发工具 |

三个 SOP 是同一个插件的内部模块，使用统一安装身份和 `loopfactory` 数据归属。各模块的业务操作仍遵守独立角色、项目权限和人工决策边界。

## 工作原理

```mermaid
flowchart LR
  U[用户需求] --> E[场景入口助手]
  E --> P[Xpert Project Pipeline]
  P --> D[开发助手]
  D --> R[Runtime Provider]
  R --> C[NsJail 中的 Codex]
  C --> F[固定候选与项目文件]
  F --> V[独立执行验证]
  V --> Q[Code Review 角色]
  V -->|需要返工| H[显式修订需求]
  Q --> O[流水线路由]
  O --> A[原始软件包与证据]
  O -->|审查反馈| H
  H -->|新的流水线轮次| D
```

每个阶段由平台派发与观察。候选文件摘要将验证、审查与最终交付的软件关联起来。返工需要修订需求并进入新的原生轮次；恢复会观察原始执行，不会静默重跑任务。

认证信息加密保存在执行器插件的账号存储中，通过进程私有附件提供给 CLI，与项目文件和交付物分离。[账号与隔离边界](packages/coding-runtimes/README.md#private-execution-files)说明了具体限制，包括同次调用中 CLI 子进程的访问范围。

## 本地开发

使用 **Node.js 22.14+**，通过 Corepack 使用 [`package.json`](package.json) 中锁定的 pnpm 版本。克隆本仓库，并准备已经安装依赖的兼容 Xpert 源码目录。

本仓库使用 pnpm workspace 和原生递归脚本，按工作区依赖顺序逐包构建。根目录的 `test` 和 `typecheck` 会先构建工作区，不依赖已有的 `dist` 产物。

当前预览基于 [`tools/host-sdk-source.json`](tools/host-sdk-source.json) 固定的 Xpert 提交和[声明及表单多语言补丁](tools/host-sdk-i18n.patch)，配对构建 Contracts 与 Plugin SDK。请准备该提交的干净检出目录。脚本校验补丁的 SHA-256，仅在临时副本应用补丁，两份归档都通过锁文件摘要校验后才更新本地预览。原检出目录保持不变。先构建归档，再安装工作区依赖。

```sh
node tools/prepare-host-sdk.mjs /absolute/path/to/pinned-xpert
node tools/ci-sdk.mjs
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm typecheck
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
corepack pnpm test:archive packages/loopfactory
```

`prepare-host-sdk` 记录两个归档的源码提交和摘要，`ci-sdk` 对照锁文件校验 SHA-512。CI 也会校验缓存中的归档。`verify` 检查使用指南的本地链接、品牌生成结果、插件元数据、生命周期和 View 构建产物。

`pack:plugins` 将原生插件 tarball、[标准 SOP 包](packages/loopfactory/sops/plugin.json)的 ZIP 和两者的 SHA-256 清单写入 `artifacts/`。要使用标准 SOP，请在“插件 → Agent 插件”中另行[导入 ZIP](docs/features/zh-CN/sop-authoring.md#导入与改编)。`test:archive` 使用本工作区的宿主依赖或指定的兼容宿主目录验证隔离导入。

两个归档必须与工作区文件依赖和锁文件一致。工作区通过 overrides 为所有包统一指定 Contracts 和 Plugin SDK 的来源，自动安装的对等依赖也使用这两个归档。上游版本号为 **3.42.0**，但配对源码构建不等同于该版本的公开 npm 包。截至 2026-12-11，公开 SDK **3.43.0** 仍缺少所需的 Provider 交付恢复契约，不能仅按版本号判断宿主兼容性。

修改品牌时，编辑 [`tools/brand.mjs`](tools/brand.mjs)，运行 `corepack pnpm brand:generate`，再打开 [`assets/branding/preview.html`](assets/branding/preview.html) 检查。生成的 SVG 与各包的模块作为源码资产入库，不需要 CDN 或共享运行时包。

## 宿主要求与当前边界

- **当前执行路径**：Codex 使用 `loopfactory-codex`。[Claude Code](packages/coding-runtimes/images/nsjail-claude/README.md) 使用 `loopfactory-claude` 和独立 API Key，默认关闭。Linux CLI 已在独立 NsJail 中通过模拟接口验证，尚未验证真实模型交付。
- **需要配对宿主。** 按[配置检查指南](docs/features/zh-CN/getting-started.md)确认通用执行器、沙箱与恢复能力已就绪。安装插件或升级 SDK 不会自动升级服务端。
- **预览 SOP**：本地软件包已跑通成功和返工路径，剩余异常场景见[验收记录](docs/implementation/acceptance.md)。[标准 SOP 包](docs/features/zh-CN/sop-authoring.md) 已包含方案评审与冻结、需求到 PR、缺陷修复到 PR、前端预览到 PR 和外部目标发布与安装。远端 PR 交付和实际安装仍需端到端验证。
- **执行环境前提**：默认模板使用已授权 Runtime Binding 和公开能力。Coding Project 的正式评审/接受、Software Delivery 的 CI/发布要求继续保留，这些场景的完整 NsJail 路径仍需独立验收；核心不以具体外部执行产品为前置。
- **模型与 CLI 分别连接**：角色助手需要可用的平台模型，每个 CLI 都需要独立有效的账号。登录其中一方不会配置另一方；账号复用遵守现有用户与组织范围。
- **有界产物**：本地软件包候选单文件上限 24 MiB、总量上限 64 MiB，更大产物需要后续支持。Agent 的通过报告不会批准人工节点，也不授予对外发布权限。

## 参与贡献

场景、执行器与 View 问题请提交到 [LoopFactory Issues](https://github.com/xpert-ai/loop-factory/issues)，通用平台问题请提交到 [Xpert](https://github.com/xpert-ai/xpert/issues)。请附上包版本、所需宿主能力、复现步骤与脱敏日志，不要提交账号凭据、加密密钥或私有项目数据。

欢迎完善宿主配置、异常场景覆盖、Coding CLI Provider、执行环境适配器和上手体验。请保持平台对流水线的统一管理，将 Coding 领域判断留在 LoopFactory。参见[运行时扩展](docs/features/zh-CN/accounts-runtime.md)、[文件交付](docs/features/zh-CN/sop-authoring.md#coding-文件交付)与[源码来源](docs/migration/sources.json)。

## 许可证

本仓库包含不同许可证的包。根目录的 [MIT 许可证](LICENSE)与新建 LoopFactory/Runtime 源码的许可，不会重新授权导入代码。Coding Project、Code Review、Software Delivery 及共享 UI 保留 **AGPL-3.0**；打包组件保留各自声明。使用和分发时请查看每个包的许可证及 [NOTICE.md](NOTICE.md)。Xpert Platform 是独立项目，适用其自身的许可条款。

## 发布流程

[CI](.github/workflows/ci.yml) 验证并打包一个插件；[Release](.github/workflows/release.yml) 校验配对 SDK，在锁定预览归档期间明确跳过版本 PR 和 npm 发布。切换到经过测试的公共 SDK 后，才启用 Changesets 与 npm OIDC 发布。详见[发布指南](docs/development/releasing.md)。
