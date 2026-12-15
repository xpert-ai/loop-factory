# LoopFactory 后续实施与验收盘点

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-09 文档审核：本页保留原计划与当时状态，不作为当前未完成清单。已实现行为见[中文功能文档](../features/zh-CN/index.md) / [English](../features/en/index.md)，未实现与待验收事项见[12 月 9 日清单](2026-12-09-remaining-work.md)。

日期：2026-12-08（Asia/Shanghai）。本次核对计划、源码、已有验收回执和远端 Actions；没有重新运行业务任务、切换本地服务或发布 npm 包。

> 下文保留推进前的盘点基线。用户随后批准按顺序实施，第一批的当前实现与验收见[单插件首次使用](../implementation/unified-first-use.md)；运行中新增的通用进程取消补充已单独批准，见 [P1-PROCESS-REJECTION](p1-process-rejection-review.md)。公共 SDK、CI/Release 和其余 SOP 待办没有因此自动完成。 第二批已完成当前实体初始化清理、发布工具链修复、数据库/制品本地验证及 SDK 文本集成预检查，详见[当前 schema 与发布准备](../implementation/schema-release-readiness.md)。后续已完成[独立主线集成与隔离回归](../implementation/main-integration.md)：SDK/API 构建、平台/Runner/Desktop 回归及新 SDK 下 LoopFactory 的 485 项测试通过。远端 CI、公共 SDK 发布及合并后版本的业务服务切换仍待完成。

## 1. 当前决策与基线

本记录是原总体计划的当前执行补充。后续用户决定优先于原计划中的历史设计：

- 只安装、发布一个 `@xpert-ai/plugin-loopfactory`，Coding Project、Code Review、Software Delivery 是内部 SOP 模块，Runtime 与账号也属于同一插件。
- 仓库只使用 pnpm；作为全新功能，不做旧插件、旧名称或旧数据兼容。
- Project Pipeline 负责调度，Agent/CLI 通过文件完成 Coding 交接和判断；NsJail 保持领域无关。
- 核心不假定 Pro Docker 或 Cloud Computer 存在。未来具体环境及认证来源由独立扩展接入。
- LoopFactory 内部继续按已批准计划实施；任何新增平台接口、权限或行为变化，先提交具体方案审核。

| 所属仓库 | 当前状态 | 后续事项 |
| --- | --- | --- |
| `loop-factory` | `main` 的 `bd51664` 已推送；一个公共插件、私有内部包、pnpm、单包发布工作流已提交 | 新单插件真实安装验收；修复远端工程检查；正式发布依赖仍未闭合 |
| `xpert` | `codex/loopcoding-plan` 的 8 个平台提交已在本地提交，HEAD 为 `b6a7e1e93`；远端没有该分支 | 与当前主线集成、回归及发布对应 SDK；不能把本地配对成功视作公共版本可用 |
| 文档 | 本次盘点前有 55 个文档文件未跟踪，原总计划仍包含已被取代的多插件/迁移设计 | 更新现行设计与验收说明，另批审核纳入版本控制；保留历史验收事实 |

本次仅 fetch 了 Xpert 远端引用，没有合并或修改工作区代码。远端 `main` 为 `3e0551d6c`，与本地分支分别有 29/8 个独有提交；`git cherry` 显示这 8 个补丁尚无相同补丁进入远端主线。现有无关前端生成文件改动保留。

## 2. 已完成的基础与证据边界

| 阶段 | 已有实现/验证 | 尚不能宣称完成的部分 |
| --- | --- | --- |
| M1 工程基础 | 单插件装配、内部模块与实体归属、构建、打包、公开扩展入口；源码已推送 | 远端 CI、公共 SDK 配套与 npm 发布；新单插件的真实平台安装 |
| M2 审查与工作台 | 本地固定快照经独立角色审查和复核；看板与精确 Pipeline/执行导航已有实测 | 本地审查人工归档、GitHub PR 完整闭环、统一入口真实模型对话 |
| M3 Runtime | Codex/NsJail、文件交接、取消、API 重启观察原进程、状态同步已实测 | 更完整的 Runner 丢失/失联等故障矩阵；干净配方镜像上的完整业务复验 |
| M3A 账号 | 插件内加密持久化、View、独立登录、跨任务复用、多账号及默认选择已实测；未知合成扩展验证通过 | 供应商真实 token 轮换、真实账号退出、完整跨用户/租户及撤销矩阵 |
| M4 交付 | `package-local` 成功交付、真实业务返工后新 Round 交付已有实测 | 新整合包复验、完整异常矩阵；`feature-pr` 尚无流水线实现 |
| M5 更多 SOP | 原计划与设计范围存在 | bugfix/frontend/design/release 专用 SOP、Claude Runtime 尚未完成 |
| M6 / E1 | 扩展契约及边界已设计 | 个人 Runner/Native、具体外部环境及认证适配尚未实现；均为后置可选项 |

最近一次单插件本地检查回执：431 项通过、31 项 PostgreSQL 测试跳过，11 项发布逻辑测试通过；构建、类型检查、元数据/生命周期、工作区外生产依赖安装、扩展导入及外部 TypeScript 消费通过。此次盘点没有重复运行这些检查。旧五插件环境中的成功业务记录，不能代替新整合包的运行验收。

## 3. 优先收尾的实现缺口

### A. 核心与具体执行环境的边界尚未彻底收拢

源码仍存在具体产品假设：

- `packages/coding-project/src/template.ts` 固定 `ProComputer` 和 `docker-sandbox`。
- `packages/software-delivery/src/catalog.ts` 的开发角色固定相同 middleware/provider；`src/runtime.ts` 的委派提示固定 `codex-computer`。
- `packages/loopfactory/src/catalog.ts` 仍将 `Pro Computer` 列为编码项目要求。

这不否定已经通过的 `package-local` NsJail 路径，但说明整个产品尚未完成开源环境的独立化。下一批应让默认模板通过已授权 Runtime Binding、公开能力和文件交接选择执行方式；具体产品接线放到独立扩展。保留当前 SOP 的审查、批准和交付语义，不能只删提示词或把要求改名来声称兼容。现有协议键不因包含某个词就一律重命名。

Code Review 还保留了旧行升级 SQL 与对应迁移测试，例如 `migrations/20261104-organization-ownership.sql` 和 `tests/organization-ownership-db.test.ts` 中的 legacy rows 用例。按“全新功能”决定检查并清理这些历史兼容内容，保留新安装所需的当前 schema 初始化与持久化验证。不要把所有 SQL 初始化或正常业务状态都误当兼容代码删除。

所属仓库：**loop-factory**。优先使用现有公开接口；只有接入证明确有缺口时，才另提 Xpert 审核。

### B. 新单插件还缺少完整的首次使用闭环

根 appConfig 目前初始化的是只读工作台助手；其他角色模板虽然可以发现，仍需完成发布和项目绑定。目录的 `readiness` 固定为 `not-verified`，`feature-pr` 的 `refs` 为空。已有场景自己的启动校验，不等同于总计划承诺的统一就绪检查。

1. 用新整合制品验证真实安装、实体/权限/View/Provider 注册与卸载边界，建立新项目及新绑定。保留现有数据库和用户历史，不实施旧插件数据迁移。
2. 在有管理权限的流程中引导角色发布与绑定配置，检查模型、账号、Runtime、文件能力和仓库权限；返回明确阻塞原因与可执行入口。账号已保存不能等同于供应商仍有额度。
3. 验证从统一入口进入可用 SOP、创建 Case、观察原生 Pipeline、打开交付文件的完整用户路径；继续保证只读入口不偷偷执行受控动作。
4. 在新包上复验本地包成功路径与一次返工，确认多账号复用和 API 重启后没有重复登录或重复执行。

所属仓库：**loop-factory**，配合已批准的本地 Xpert 环境。公共 SDK 发布不应阻塞配对本地环境的这轮验收。

### C. 工程检查与公共发布仍有实际阻塞

本次直接读取 GitHub 失败日志：

- [LoopFactory CI / 48053436001](https://github.com/xpert-ai/loop-factory/actions/runs/48053436001)：预览 SDK 准备阶段失败，`LOOPFACTORY_PREVIEW_SDK_URL` 为空。需要可获取且与锁文件摘要一致的受审制品，或切换到包含所需能力的已发布 SDK。
- [Release LoopFactory / 48053436178](https://github.com/xpert-ai/loop-factory/actions/runs/48053436178)：更早停在 `npm install -g npm@^11.5.1`，报 `Cannot find module 'promise-retry'`；需要修复工作流工具引导并复跑，当前日志不足以断言更深层原因。
- 正式 npm 发布另受 `assertPublicSdk` 限制：目前公共插件开发依赖使用本地配对 SDK archive，不能仅配置下载地址就解除发布门禁。
- 需要在独立 Xpert worktree 对齐新主线并回归已批准补丁，交付包含这些能力的公共 SDK，更新并验证真实最小 peer 版本。新增语义变更仍需审核。
- npm trusted publisher、Actions 创建版本 PR 的权限及首次包发布流程尚未实际验收。代码推送成功不等于包已发布。

所属仓库：CI/Release 为 **loop-factory**；主线集成与 SDK 为 **xpert**。外部发布及远端配置按具体操作处理，本次盘点不执行。

## 4. 已有能力需要补齐的验收

| 验收项 | 需要证明的结果 |
| --- | --- |
| Code Review | 本地审查人工归档；真实 GitHub 固定 PR → 独立审查 → CI → 人工确认 → 一次远端评论；新 HEAD 作废旧结论，丢失回执后观察不重复发布 |
| 持久化 | 使用专用测试库运行当前跳过的 PostgreSQL 测试；先按新功能边界整理旧迁移用例，再验证事务、幂等、并发、Webhook 和权限；不在用户业务库做破坏性测试 |
| Runtime/账号 | Runner 消失、租约竞争、跨用户/租户及撤销、真实凭据刷新/退出；原绑定/来源不可用时明确阻塞，不重放或静默换账号/环境 |
| 文件与业务 | 候选或报告摘要不符、过期结论、缺少证据、重复回调/交付、并发 Case、预算耗尽；保留原始文件和业务/技术失败区别 |
| 可复现环境 | 用已固定版本的干净 Codex Runner 镜像跑完整交付；新单插件环境覆盖浏览器事件流重连，避免本机多份 Nest/RxJS 依赖再次造成崩溃 |

历史上已经通过的重启、取消、多账号及业务返工不是待实现功能；此处区分新整合包回归与尚未覆盖的分支。不得因历史测试通过就省略改变了装配、实体命名空间和插件归属后的安装验证。

## 5. 后续新增 SOP

**M4 下一条实际功能是 `feature-pr`。** 当前只是目录占位，需要实现需求文件 → 开发委派 → 固定候选 → 独立验证与复用 Code Review → 返工或批准创建/更新 PR → CI/回执 → 交付 PR。继续复用平台 Pipeline、已有 Codex Provider 和文件证据；不新增调度器，也不默认合并或生产部署。

之后按 M5 分批实现：

1. `bugfix`：先有失败复现和修复前后回归证据，再审查交付。
2. `frontend`：可访问预览、交互/视觉/可访问性检查及人工预览关口。
3. `design`：需求与技术方案、独立评审、人工冻结，不隐式开始编码。
4. `release`：绑定已经验收的精确候选和摘要，显式目标与授权，安装验证及交付回执；不重新打包冒充原候选。
5. Claude Runtime：独立 CLI/认证适配，复用账户与环境扩展契约；单独完成执行、恢复和认证验收。

现有 Software Delivery 已有 PR/CI/发布领域代码，但其存在不等于上述通用文件 SOP 已实现或在开源环境验收。

## 6. 平台边界与推荐顺序

P0/P6、P1 及重连、P5-AUTH、P7-HISTORY、P1-ADMISSION 的已批准补丁已有实现，不作为新架构重做。当前不应预先增加平台账号实体、第二个 Runtime registry 或 Coding 专用沙箱协议。

P2 正式接受桥接、P3 直接 Runtime 派发、P4 个人 Runner，以及未来具体外部环境适配，都仅在相应场景实际需要且方案审核后推进。Agent 报告通过继续不等于平台正式接受。Pro/Cloud Computer 不属于核心的必经前置。

推荐后续批次：

1. **开源执行边界收尾 + 新单插件安装/首次使用验收**（LoopFactory 优先，目标是用户可手动验收）。
2. **CI/Release 修复与配套 SDK 集成准备**（LoopFactory + Xpert；可与本地验收并行，正式发布前必须闭合）。
3. **Review 远端闭环及现有异常/数据库验收**（LoopFactory；真实远端写入使用明确授权的测试对象）。
4. **实现 `feature-pr`**，完成 M4 主干。
5. **M5 更多 SOP 与 Claude**；M6/E1 独立后置。

按用户既定流程继续分批列出所属仓库、变更及验证结果，审核暂存后再提交。本次仅更新盘点和文档状态，没有暂存或提交。
