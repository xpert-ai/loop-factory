# Xpert 主线集成与 SDK 消费者验证

> 历史实施回执：文中的“当前”“尚未”和版本号属于记录当时；后续进度见[当前功能文档](../features/zh-CN/index.md)与[剩余清单](../plans/2026-12-09-remaining-work.md)。本次审核保留原验收事实，不将不同批次测试数相加。

日期：2026-12-08（Asia/Shanghai）。接续[当前 schema 与发布准备](schema-release-readiness.md)。本批完成源码集成、构建与隔离回归，没有切换现有手动验收服务，没有暂存、提交、推送或发布。

## 所属仓库与审核位置

| 仓库 | 本批位置与状态 |
| --- | --- |
| xpert | `/Users/lilinhao/.codex/worktrees/loopfactory-main/xpert`，分支 `codex/loopfactory-main-integration`；以最新 `origin/main` 为基线，将已批准补丁合入工作区，保持未暂存 |
| loop-factory | `/Users/lilinhao/tiwen/loop-factory`；本批仅补充集成回执和计划进度，保留当前 SDK archive/锁文件及运行配对环境 |

新 Xpert 工作区已关联当前聊天。原 `/Users/lilinhao/tiwen/worktrees/loopcoding-plan/xpert` 保留，仍是当前验收服务的来源；其中的未提交改动和无关前端生成文件没有覆盖或搬走。后续平台主线集成应审核新工作区，避免将两个工作区当作两套不同功能重复提交。

## 源码集成

- 主线基线：`3e0551d6cb486ed6d3e6d1f583059c7699f2d1f1`。
- 已批准平台分支：`b6a7e1e93c549d8c22ecde1f68f7e40464bf90be`，包含此前 8 个提交。
- 先使用 Git 的三方合并结果，将相对于最新主线的增量应用到新工作区，再应用已批准的 P1-PROCESS-REJECTION SDK、宿主、Runner 补丁和新增文件。没有生成合并或功能提交。
- 原工作区 6 个无关前端生成文件未带入。新工作区构建自身生成的 4 个无关插件资源文件已恢复为主线内容，不纳入集成改动。
- 审核范围仍为已批准的平台能力：插件抽离与通用任务派发、按 Invocation 授权的沙箱进程、插件后台操作、私有文件、重连、未启动检查与取消、历史轮次查询。没有新增 Coding 专用平台接口。

本批额外修复仅涉及 `packages/server-ai/src/xpert-project/runtime/project-task-dispatch.integration.spec.ts` 的测试夹具：为已模拟的 Runtime Context 补齐 `enabledProjectSkillNames()`，与通用任务派发读取项目技能的现有行为一致。未修改生产逻辑、权限或调度语义。

最终工作区有 62 个已跟踪文件变更、36 个新增文件，index 为空。私有回执记录完整路径列表、补丁 SHA-256 和新增文件摘要；源码指纹为 `e93d73a46d1b7314f6c9af48f16df601cce271be8390335e1fb1469bba846072`。HEAD 单独不能代表这些未提交改动。

## 验证结果

使用 Node 24.14.1、平台固定 pnpm 10.24.0；LoopFactory 消费者使用其固定 pnpm 11.15.1。全部数据库检查使用明确命名的专用测试数据库和隔离 schema，未读取或迁移业务表。

| 验证 | 结果与边界 |
| --- | --- |
| 平台冻结安装 | 通过，独立 node_modules |
| Contracts / SDK 构建 | 通过 |
| SDK 全量 Jest | 88 suites，621 通过、1 条 Linux 身份条件测试在 macOS 跳过 |
| 宿主定向回归 | 23 suites 通过，396 通过；首轮另有任务派发数据库用例未启用，后续单独补跑 |
| 任务派发 / 回执数据库回归 | 2 suites，138 通过、1 跳过；覆盖取消后新尝试、独立评审、可靠回执及任务协调 |
| API 插件启动测试 | 24 通过 |
| API development 构建 | API 及 15 个依赖目标通过；Webpack 有 3 条动态插件加载依赖分析警告，无编译错误 |
| Runner macOS 单元测试 | 185 条中 150 通过、35 条条件跳过 |
| Runner 独立 Linux 容器 | 185 条中 175 通过、10 条条件跳过；开启有界存储挂载检查，未运行需联网的网络集成组 |
| Desktop 隔离验证 | 按主线 `.deploy/desktop/README.md` 执行：安装检查 3 项通过；完整测试 665 通过、26 跳过；contracts 重建、类型检查、renderer build 通过。未做其他操作系统构建或安装器发布 |
| LoopFactory 消费者完整回归 | 使用新 SDK/Contracts source archive，485 项全部通过、0 跳过，含完整 PostgreSQL 套件；另有 11 项发布测试通过 |
| LoopFactory 类型、元数据与制品 | 类型检查、生成资源检查、生命周期、打包、工作区外安装、ESM/CJS 扩展与外部 TypeScript 消费者均通过 |

这些套件存在重叠，不应直接相加作为独立测试总数。

验证过程中修正了三个测试环境问题：Linux 容器首次挂载缺少仓库目录层级且沿用了运行镜像的网络/身份设置；任务派发首次指定了不符合其专用数据库命名要求的测试库；隔离消费者副本缺少元数据校验需要的 Git 基线。均保留首次失败日志并修正测试环境重跑，没有降低生产隔离或放宽数据库保护。任务派发随后暴露并修复了上述夹具遗漏。

## SDK 与插件制品

从合并后的源码构建并打包，在受保护的本地验收目录创建 LoopFactory 当前源码的隔离副本，将所有 SDK/Contracts 消费统一指向这些 archive。原 LoopFactory 仓库的依赖没有替换。

| 制品 | SHA-256 |
| --- | --- |
| SDK source preview（package version 3.42.0） | `2f44adf320f177a318aa230bd09e85a2c23e967a81e44aee51b1a871ed67d56b` |
| Contracts source preview（package version 3.42.0） | `e06cfb37a2baaea96166d31ddc87a3dff5299179e9fdfd20089a3dd0300f013d` |
| 隔离消费者生成的 LoopFactory 0.1.0 | `2548069cd5bb5dbac8a2cf64be3540f99ab18111e2483adf6520d3dd81202a81` |

版本号来自主线 package.json，但 archive 含未发布的平台补丁，**不是公开 npm 3.42.0 可用性的证明**。这些制品未上传。下述本地服务切换刷新的是原仓库的 code 插件注册，不是安装此隔离消费者 archive。

完整命令、来源清单、初次失败及最终通过回执位于 `.xpert-local-environment/loop-factory/main-integration-20261208`，保持在仓库外。

## 暂存与手动验收准备

2026-12-08，按用户要求暂存 LoopFactory 86 个文件、新 Xpert 集成 worktree 96 个文件；没有提交。所有 `docs` 仍未暂存。平台构建产生的 draft / skill-engineering 两组远程组件共 4 个文件另留在工作区，未混入本批暂存。

API 与 Cloud 已切换到上述新 Xpert 集成 worktree，标准 build → schema apply → schema verify → serve 流程通过。复用原数据库、数据目录、加密设置及现有 Runner；没有重置数据或重新初始化应用。LoopFactory 仍为单个 `@xpert-ai/plugin-loopfactory`，版本 0.1.0，实际状态为 loaded。

启动暴露了本地共享插件目录的依赖身份问题：原有插件从旧 checkout 解析 NestJS，刷新后的 LoopFactory 安装目录另有私有 NestJS / RxJS，造成 DiscoveryService 的 ModulesContainer 注入失败。此次仅在仓库外的本地安装目录对齐宿主依赖，保留原目录和恢复记录；39 个实际加载路径的 Nest / CQRS / RxJS 身份检查通过。失败启动保护经平台 `PluginStartupState.allowRetry()` 准备一次重试，保留原配置和失败证据，再通过完整启动流程。此环境处理不等于通用安装器或发布包的依赖治理已经修复，后续部署可能需要重新对齐；通用修复应另行审核。

已检查：

- API / Cloud HTTP 200，监听进程均来自新 worktree。
- 两个保存账号及默认账号记录与切换前一致，均 ready、无占用。
- 现有项目的六角色绑定、已发布角色和账号来源检查通过；界面仍准确显示“执行条件待验证”。
- 新建只读对话，主模型成功调用 `loopfactory_preflight`。
- 在当前项目已启用 NsJail 的角色会话中，通过受授权的 terminal API 执行无副作用命令并收到预期标记。入口助手自身未启用沙箱，不能使用其会话作为沙箱探针。
- 重载宿主页面后，看板、SOP 配置检查和软件包入口正常显示。

手动验收使用“LoopFactory 单插件验收”项目，先通过软件包入口创建新 Case，检查开发、独立验证、代码审查及交付。此次切换尚未重跑完整 Coding Agent / Pipeline 业务链路，不能将启动检查当作新版本的完整业务验收。来源、入口、进程、依赖调整与恢复回执保存在仓库外的 `.xpert-local-environment/loop-factory/manual-acceptance-20261208`。

## 下一步

1. 用户手动验收并按仓库审核已暂存实现；平台审核位置使用上面的新集成 worktree。审核通过后再提交，原工作区保持保留。
2. 在审核后的确切平台提交上重建并发布配套 SDK，或先提供有来源和摘要的受审预览 archive 以恢复干净 CI；公共发布依然不得绕过 file SDK 限制。
3. 在当前集成版本上完成真实账号复用与 Pipeline 手动验收，并另行处理共享 Nest 依赖的通用安装治理；本批构建、启动与隔离测试不能代替业务验收和全新安装验证。
4. 原计划继续推进 Code Review 的真实远端闭环和 `feature-pr`。远端评论、PR 或包发布使用明确审核的目标与操作。

当前 API `/api/health/ready` 与 Cloud UI 均返回 HTTP 200，服务已来自新集成工作区；详细验证边界见上面的手动验收准备记录。
