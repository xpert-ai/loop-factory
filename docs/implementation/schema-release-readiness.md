# 当前 schema、CI/Release 与 SDK 集成准备

> 历史实施回执：文中的“当前”“尚未”和版本号属于记录当时；后续进度见[当前功能文档](../features/zh-CN/index.md)与[剩余清单](../plans/2026-12-09-remaining-work.md)。本次审核保留原验收事实，不将不同批次测试数相加。

日期：2026-12-08（Asia/Shanghai）。本批接续[单插件首次使用验收](unified-first-use.md)，保持运行中的本地服务、业务数据和账号不变。代码尚未暂存、提交或发布。

后续进展：已在独立 Xpert worktree 完成主线集成、构建、平台回归和新 SDK 下的 LoopFactory 完整验证，见[主线集成回执](main-integration.md)。下文保留本批当时的集成准备状态；公共 SDK 发布与业务服务切换仍未执行。

## 所属仓库：loop-factory

### 当前实体初始化

- 删除 Code Review 的 11 个历史 SQL 文件及打包入口，不再提供旧行回填、个人策略接管、内联凭据升级或宿主用户目录回填。
- Pipeline 的两条复合范围外键和交付状态 CHECK 移入 TypeORM 实体，与原有三个唯一约束一起生效。证据和交付必须匹配同一 binding 的 tenant、organization、project、user；操作去重与合法交付状态继续受数据库约束保护。
- 策略所有权统一为 Assistant。移除旧所有权枚举、接管审计动作及相关 UI 文案；保留助手重新绑定、暂停执行、配置版本检查和历史结果访问隔离。
- 持久化测试通过当前实体创建新 schema，直接检查数据库拒绝越界、重复和无效状态；历史升级测试替换或删除，不对用户现有数据库执行转换。最低 TypeORM peer 对齐实际验证的 0.3.28。

### CI 与发布入口

- CI/Release 固定 Node 24.14.1，使用自带 npm 11.11.0，删除易失败的全局 npm 自升级步骤。
- 两个工作流提供独立 PostgreSQL 16 服务与 `xpert_pipeline_test_ci` 数据库，让数据库测试参与验证。测试仍限制只能使用明确命名的专用数据库。
- `release:publish` 在发布前增加 `test:archive packages/loopfactory`：在工作区外安装生产依赖，验证插件加载与生命周期、ESM/CJS 扩展入口和外部 TypeScript 消费者；之后仍只发布已经核验的同一个 tarball。
- 预览 SDK 的 HTTPS 下载与 SHA-512 校验、正式发布拒绝 file SDK、registry 回执核对、单包发布边界均保留。

### 本地验证

环境：Node 24.14.1、pnpm 11.15.1。回执位于本机忽略目录 `.xpert-local-environment/loop-factory/schema-release-20261208`。

| 检查 | 结果 |
| --- | --- |
| 冻结锁文件安装、预览 SDK 摘要校验 | 通过 |
| 工作区构建与普通测试 | 443 通过；未传数据库 URL 的这一轮有 28 个数据库入口跳过 |
| 专用 PostgreSQL 库完整 Code Review 测试 | 143 通过、0 跳过；包含上述部分普通测试，不能与 443 直接相加 |
| 全工作区类型检查、插件元数据与生命周期 | 通过 |
| 发布逻辑 | 11 项通过 |
| 工作流配置 | YAML 解析、固定工具链与专用数据库选择通过 |
| 打包 | 单一插件产物，包内无历史 SQL/migrations |
| 工作区外制品安装与加载 | 通过；ESM/CJS 入口、生命周期及外部 TypeScript 消费者均通过 |

当前 archive SHA-256：`f8241963a80e9bccf26741ae43628d00548cf306afa9a495272b52ca40add8c0`，版本仍为开发中的 0.1.0，未发布。

这是本地源码与制品验证。尚未推送本批工作流，不能宣称 GitHub Actions 或 npm OIDC 已通过。

## 所属仓库：xpert（本批只读集成准备）

- 本地工作分支：`codex/loopcoding-plan`，HEAD `b6a7e1e93c549d8c22ecde1f68f7e40464bf90be`。
- 最新远端主线：`3e0551d6cb486ed6d3e6d1f583059c7699f2d1f1`，SDK package 版本为 3.42.0。两侧分别有 8 / 29 个独有提交。
- `git merge-tree` 自动合并成功。包含待审核 P1-PROCESS-REJECTION 的 SDK、宿主、Runner 补丁及三个新增文件，在临时 index 对合并树执行 `git apply --cached --check` 通过。
- 未改变 Xpert 工作区、真实 index、分支、运行服务或已有前端生成文件。此检查只说明没有文本冲突，不能替代合并后构建、SDK 回归或宿主验收。
- 主线尚无 `agent/runtime/sandbox-process.ts`、`sandbox/plugin-operations.ts`、`sandbox/private-files.ts`。因此不能仅将插件依赖从本地 archive 改为公开 3.42.0，就宣称支持所需能力。

## 后续集成与发布条件

1. 按仓库审核并提交当前未提交实现；Xpert 先包含已批准的 P1-PROCESS-REJECTION 配套代码。
2. 在独立 Xpert worktree 集成最新主线和已批准补丁，构建 contracts/SDK/宿主，并完成范围权限、取消、重连、状态同步和 Runner 回归；新增语义差异仍需单独审核。
3. 公共 SDK 发布之前，干净 CI 需要可访问的受审 SDK archive 地址，且字节必须与当前锁文件完全相符。尚未配置或上传此制品，不绕过校验、不提交 SDK 二进制。
4. 正式发布须等待包含这些契约的公共 SDK，重新验证并设置真实最小 peer 版本，移除本地 archive 依赖；再验收 Actions 版本 PR 权限、npm trusted publisher 和首发流程。

上述外部发布、远端配置和主线运行回归尚未执行。本批不会通过迁移业务数据或替换当前验收服务来验证源码清理。
