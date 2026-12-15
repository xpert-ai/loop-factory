# 现有实现的分批审核与提交

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

工作方式：每批先检查变更与验证证据，再暂存该批供用户审核。只有用户批准当前暂存内容后才提交；不自动提交后续批次，不推送远端。两个仓库独立提交，跨仓依赖明确记录。发现混合职责的文件时按 hunk 拆分，避免把未审核内容一起提交。

用户补充要求：后续每批代码清单与交接回复均明确列出所属仓库、绝对 checkout 路径及提交/暂存状态。本次使用的 Xpert worktree 为 `<worktrees>/loopcoding-plan/xpert`；LoopFactory 为 `loop-factory/`。审核文档存放在 LoopFactory，不等于将该仓库文档混入 Xpert 的代码提交。

## 当前工作区管理方式

按用户要求，LoopFactory 已改为仅使用 pnpm workspace：删除 Nx 配置、依赖和调用，以原生递归命令按依赖顺序串行执行；test/typecheck 先构建。冻结安装、构建、类型检查和 verify 通过；自动测试 428 项通过，31 项因未配置专用 PostgreSQL URL 跳过。同时补齐 Coding Project 已有项目图标的测试断言。所有非 docs 变更已更新到整体暂存区，未提交或推送；下文原 Nx 验证记录仅为历史证据。

## 当前审核方式更新

用户随后要求将 LoopFactory 中除 docs 目录外的现有文件全部暂存、由用户整体审核。已执行：根目录和各包的 docs 都留在工作区，其他非忽略文件按完整版本暂存；撤销 6A 的局部暂存方案。当前整体暂存尚未提交或推送，先前 6A 的 12 项测试及构建只证明该基础快照，不等同于全仓验收。以下后续分批安排保留为历史计划，整体审核优先。

## 分批顺序

| 批次 | 仓库 | 范围与审核重点 |
| --- | --- | --- |
| 1 | Xpert worktree | P7：历史轮次节点与执行查询，保持历史只读及原权限 |
| 2 | Xpert worktree | P0/P6：Coding Project 外置加载、镜像依赖、任务 Provider 通用化 |
| 3 | Xpert worktree | P1/P5 公共契约与 Runner：通用沙箱执行、私有文件、资源边界；按契约依赖拆子批 |
| 4A | Xpert worktree | NsJail 宿主适配、私有文件、显式启动模式、被动重连与取消；已提交 |
| 4B | Xpert worktree | P1/P5 Invocation 授权、执行与文件接线；已提交 |
| 4C | Xpert worktree | 独立插件后台操作、可空会话存储、目录预算与模块接线；已提交 |
| 5 | Xpert worktree | P1-ADMISSION：无启动句柄的被动核实、租约保护、固定 Provider、CAS 和回归测试 |
| 6A | LoopFactory | 独立可构建的工作区、共享 UI/测试工具、来源与许可、基础冻结依赖；已暂存待审 |
| 6B | LoopFactory | 通用插件工具、配对 SDK 与打包验证；按实际消费插件依赖拆分 |
| 7 | LoopFactory | Software Delivery 与 Code Review 迁移，核对包身份、默认能力和原行为 |
| 8 | LoopFactory | Coding Runtimes：执行与文件交接、扩展契约；账号加密、多账号与 View 分子批审核 |
| 9 | LoopFactory | Coding Project：迁移与新的本地软件包 SOP、独立角色、Code Review 集成及交付证据 |
| 10 | LoopFactory | 统一入口、产品文档、实施/验收记录、最终依赖锁与发布说明的一致性 |

后续批次尚未完成审查；暂存前逐批列出确切文件、接口变化、依赖、测试证据和未解决问题。为保持提交可构建，相邻批次可能按实际接口依赖合并或拆细，并先说明理由。

## 第一批：P7 历史查询

状态：用户批准后已提交，commit `943a339e72b396cd6a4ac2a2539536a77c8d2cae`，标题 `fix(pipeline): restore managed round history`。未推送远端。

只包括三个文件（路径相对 Xpert worktree）：

- `.changeset/fix-managed-pipeline-history.md`
- `packages/server-ai/src/xpert-project/pipeline/queries/pipeline-query.service.ts`
- `packages/server-ai/src/xpert-project/pipeline/queries/pipeline-managed-history.postgres.spec.ts`

问题：换轮后原节点被保留为 superseded，但历史查询只选 active，导致历史泳道遗漏节点和关联执行。

结果：仅对平台管理的历史轮次查询 active/superseded；当前轮次和 Provider 管理的轮次继续只查 active。removed/excluded 不纳入，Project/租户/组织/实例归属与历史只读保持不变。没有 schema、调度或历史责任人策略变更。

审查结果：未发现阻塞问题。新增 4 项 PostgreSQL 场景覆盖真实换轮、执行身份和只读操作、过滤边界、权限及 Provider 兼容；此前同一套件连同 6 项共享夹具测试共 10 项通过。已核对本地测试日志和原验收记录，本轮未重复运行该套件。已有真实数据与浏览器验收恢复 14 个历史节点、9 条历史执行，当前轮次和文件证据未变。本次暂存 diff 检查通过。

提交量：3 文件，244 行新增、2 行删除。其中业务代码变更为导入 In 及历史节点过滤条件；230 行是新增集成测试。Changeset 使用平台功能名称。首次提交被仓库应用发布检查拦下，补充同一 Changeset 中 `@xpert-ai/xpert-api: patch` 后通过；业务代码与测试 blob 均与用户批准的暂存版本一致。全部提交钩子通过。

建议提交标题：`fix(pipeline): restore managed round history`。

## 第二批：P0/P6 外置加载与任务 Runtime 通用化

状态：用户批准后已在 Xpert worktree 提交，commit `57f46b42bdd0430102fa57dce67fd011bde76726`，未推送。确切文件、行为变化、部署影响和验证见[第二批审核记录](2026-12-08-batch-02-platform.md)。

15 文件，85 行新增、110 行删除。本次定向测试 127 项通过，两份 API 部署锁冻结校验通过；不等同于完整 Docker 镜像或 Pro 验收。沙箱接线相关测试夹具、SDK、Runner、账号与被动重连留在后续批次。

最终提交为 16 文件、89 行新增、114 行删除：提交钩子额外规范化根锁及 API production 锁中的 `retry-axios` peer 键；精确替换该键后与审批内容逐字一致，无版本、integrity 或依赖关系变化，业务与测试 blob 未变。已排除误用全局 pnpm 10.33 产生的大量锁漂移；后续命令在受保护本地目录使用 Corepack shim，确保嵌套 `pnpm` 同样遵循仓库指定的 10.24。

## 第三批 A：SDK 公共契约

所属仓库：Xpert worktree，路径 `<worktrees>/loopcoding-plan/xpert`。

状态：用户批准后已提交 `3b5785c84a41594b849ff0696a1cd1e808ee3ecf`，未推送。13 文件、352 行新增、2 行删除均与审批暂存 blob 一致，全部提交钩子通过。详见[3A 审核记录](2026-12-08-batch-03a-sdk.md)。35 项定向测试与 SDK 类型检查通过。

按依赖拆分：3A 为可独立编译的 SDK 契约；3B 为 Runner 的私有文件实现；第 4 批为宿主授权及后台操作接线。`ISandboxManagedService.conversationId` 的可空契约与实体使用方一起留在第 4 批，避免提前引入不完整存储改造。第 5 批的 admission 接口不混入 3A。

## 第三批 B：NsJail Runner 私有文件

所属仓库：Xpert worktree，路径 `<worktrees>/loopcoding-plan/xpert`。

状态：用户批准后已提交 `33d8f2c1b061a6feba730c3908db4728277b502a`，未推送。15 文件、856 行新增、7 行删除，批准 blob 全部保持一致，提交钩子通过，详见[3B 审核记录](2026-12-08-batch-03b-runner.md)。

完整 Runner 测试入口 105 项通过、9 项因 macOS 环境跳过；Linux 私有文件与启动模式 18 项通过；独立临时 Runner 的真实私有挂载、容量、文件通道、取消后代和 generation 丢失检查通过。审查修正镜像健康检查缺少新能力、测试未接入日常/镜像入口、容量探针与低 RLIMIT_FSIZE 冲突，以及 mountinfo 转义路径识别问题。共享 Runner 未修改或重启。

本轮真实探针使用 Docker Desktop 本地模式，容器限 1 GiB/1 CPU，未启用每 Jail cgroup v2；不作为完整生产资源隔离、完整镜像构建、宿主权限或账号业务验收的证明。下批进入第 4 批宿主接线。

通用性复核发现的附件与启动语义耦合，已按用户“请修复”处理：SDK 明确定义 `startupMode`，Runner 根据模式处理进程/服务，私有文件不再决定 readiness。3B 的 15 个文件已按批准内容提交；105 项 Runner 测试通过、9 项跳过，Linux 18 项及真实探针通过，SDK 类型与暂存检查通过。宿主能力校验、显式模式调用及 54 项配套回归已完成，保持未暂存并归入第 4 批；需配套部署，不修改当前验收环境。

## 第四批 A：NsJail 宿主适配与被动重连

所属仓库：Xpert worktree，路径 `<worktrees>/loopcoding-plan/xpert`。基线为已提交 3B 的 `33d8f2c1b061a6feba730c3908db4728277b502a`。

状态：用户批准后已提交 `292a6e00b73b1f33307b4f91c1b37544235c3c51`，未推送。21 文件、747 行新增、61 行删除，全部批准 blob 保持一致，提交钩子通过。详见[4A 审核记录](2026-12-08-batch-04a-host-adapter.md)。本批落实通用 NsJail 适配与被动重连。后续 4B 聚焦 Invocation 授权及执行接线；4C 单独审查插件后台操作和可空 conversation 存储，以保持授权与存储边界清晰。

独立暂存源码快照的 8 个宿主套件 103 项、Runner 定向 65 项、真实容器探针及暂存检查均通过。审查复现并修正任意 404 被误当作附件释放成功的问题：增加明确缺失错误码，保留无关 HTTP、授权和连接故障。配套 Runner 修复一并列入 4A，没有重写 3B 提交。

本批无 Coding/账号/插件名称分支。强制存储预算下仍拒绝无界进程和私有写入。共享环境未部署或重启，未修改用户账号和业务数据；完整镜像与生产资源验收不在本次定向检查结论内。

## 第四批 B：Invocation 沙箱授权与执行接线

所属仓库：Xpert worktree，路径 `<worktrees>/loopcoding-plan/xpert`。基线 `292a6e00b73b1f33307b4f91c1b37544235c3c51`。

状态：用户批准后已提交 `7ae3225e55268a0ea0d88eef9a3693cd53795ef3`，批准 blob 保持一致，提交钩子通过，未推送。12 文件、858 行新增、3 行删除，详见[4B 审核记录](2026-12-08-batch-04b-invocation.md)。内容为 Invocation 作用域进程/文件能力、Factory 局部注入、sandbox 部署接线及测试；独立插件后台操作、可空 conversation 存储归入 4C，admission 恢复仍为第 5 批。

审查先复现后修正了隐式环境重建、部署更新阻断旧进程控制、超长命令占用保留记录，以及工作区绑定撤销校验不足。独立暂存源码快照的 8 套件 107 项回归通过；2 个 PostgreSQL 套件共 150 项因无专用测试数据库 URL 跳过，不计作通过。提交钩子及暂存检查通过；暂存文件与实际测试源码逐字一致，快照不依赖 4C/5 的未暂存代码。当前服务和账号未修改，未执行本批新的真实业务或完整镜像验收。

## 第四批 C：独立插件后台操作与存储边界

所属仓库：Xpert worktree，路径 `<worktrees>/loopcoding-plan/xpert`。基线为已提交的 4B：`7ae3225e55268a0ea0d88eef9a3693cd53795ef3`。

状态：用户批准后已提交 `fd30d535e11066903638c5f74b41ffa81aa03aab`，批准 blob 保持一致，提交钩子通过，未推送。21 文件、1434 行新增、198 行删除，详见 [4C 审核记录](2026-12-08-batch-04c-plugin-operations.md)。本批包含可信插件独立后台操作、可空会话存储、工作区隔离与预算、匿名下载保护、模块接线及测试；无 Coding 或账号业务模型。

先复现再修正私有文件能力与普通进程耦合、空会话扩大 ORM 查询，以及新后台目录未被匿名文件路由保护的问题。独立暂存快照 8 套件 119 项全部通过，无跳过；包含真实 PostgreSQL 约束放宽、旧数据/级联保留、并发领取及重启记录验证。SDK 类型、提交钩子、暂存一致性检查通过。临时数据库和快照已清理，当前验收服务与业务数据库未修改。

会话列从 NOT NULL 放宽为可空；产生独立操作记录后，不能直接依赖旧版重新收紧约束来回退，需另行处理迁移。该限制及测试边界已列入审核记录。第 5 批 admission 恢复继续保持未暂存。

## 第五批：无启动句柄的被动核实

所属仓库：Xpert worktree，路径 `<worktrees>/loopcoding-plan/xpert`。基线 `fd30d535e11066903638c5f74b41ffa81aa03aab`。

状态：用户批准后已提交 `b6a7e1e93c549d8c22ecde1f68f7e40464bf90be`，5 文件、376 行新增与批准 blob 一致，提交钩子通过，未推送。详见 [第 5 批审核记录](2026-12-08-batch-05-admission.md)。新增可选 Provider 被动核实接口与宿主调用，保留原授权、固定 Provider、租约及确切 revision CAS；没有重跑、数据库或 HTTP 改造，具体旧 Coding 绑定条件留在插件。

先复现再修正已有 reportedOutcome 被覆盖、空字符串租约被当作不存在，以及 Provider 参数修改干扰原作用域读取的问题；补齐 version 2 终态的 reportedOutcome。独立暂存快照 7 套件、169 项全部通过，无跳过，其中新增恢复用例 20 项。SDK 类型、提交钩子与暂存一致性检查通过；本轮未修改当前服务、数据库或账号，未重复真实业务验收。

## 第六批 A：工作区与共享开发基础

所属仓库：LoopFactory，路径 `loop-factory/`。基线为原 initial commit `5f436515072fe46a0129780bf00d6032816e126c`。

状态：68 文件、13,369 行新增已暂存待审，未提交或推送。见 [6A 审核记录](2026-12-08-batch-06a-foundation.md)。包含 pnpm/Nx 基础、共享 UI、开发 harness 和来源/许可证；没有场景、账号或 Runtime 业务代码。根 package、lock、README、NOTICE 和 sources.json 只暂存本批片段，工作区的完整版本保留，审批后不得整文件重新 git add。

共享 UI 的 47 个源文件与上游逐字一致，另原样附上上游根 LICENSE。Harness 审查先复现再修正关闭失败误报成功和启动失败漏调用销毁的问题；独立暂存源码在无现有 node_modules、dist 或本地 SDK 包的目录完成冻结安装，两个包的构建/类型/test targets 通过，12 项子进程测试无跳过。包缓存被复用；这不代表完整插件或业务验收。

第 6B 批继续插件工具、配对 SDK 与打包接线；基础锁可独立安装不等于完整 Runtime preview 已实现公共依赖可复现性。

## 留待后续批次处理的事项

- LoopFactory Runtime 的 devDependency 和锁文件引用被 gitignore 排除的 `artifacts/host-sdk/*.tgz`。这是已记录的配对源码预览方案，不能直接宣称公共仓库可独立安装。6A 基础批不引入该依赖；后续 6B/Runtime 批次仍需确定并验证从干净 checkout 生成/取得该依赖的流程；不擅自改为缺少新接口的已发布 SDK。
- Xpert 的 draft、execution-observability、skill-engineering 下 6 个远程组件 app.js/app.css 属于无关或构建生成改动；保留工作区原状，不纳入本轮功能提交。
- 本地服务启动参数、账号密钥、数据库、运行回执、构建制品和 node_modules 不纳入提交。
- 现有 LICENSE 和各迁移包许可证保持原样；npm 发布、远端推送及包所有权迁移不在本轮提交审批中。
