# 第三批 B：NsJail Runner 进程私有文件

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-08。状态：用户批准后已提交 `33d8f2c1b061a6feba730c3908db4728277b502a`，未推送；15 个文件与批准的暂存 blob 完全一致，提交钩子全部通过。

- **代码所属仓库：Xpert worktree**。
- **代码路径：`<worktrees>/loopcoding-plan/xpert`**。
- 基线提交：`3b5785c84a41594b849ff0696a1cd1e808ee3ecf`。
- 本审核记录所属仓库：LoopFactory，路径 `loop-factory/`；文档未混入本批 Xpert 暂存。

## 本批实现

本批落实已批准 P5-AUTH 的 Runner 部分。私有文件 SDK 契约已在 3A 提交；按本次通用性修复，本批补入显式进程启动模式的 SDK 契约。宿主授权、后台操作、账号业务仍分别留在后续批次。

1. 在业务工作区外为单个受管进程提供私有 tmpfs，只向该进程挂载固定 `/run/xpert-private`。容量 64 MiB，单文件 RPC 上限 4 MiB，沿用每 runtime 的服务记录上限并保留释放墓碑。
2. 句柄绑定环境、generation、process、attachment；同一准备请求返回原句柄。启动只能领取一次，领取后禁止修改与复用，省略句柄不能绕过原进程绑定。旧 generation 丢失时拒绝访问，不重新创建目录冒充恢复。
3. 文件访问使用相对路径、逐层 `dir_fd`/`O_NOFOLLOW`、普通文件及单硬链接限制、大小与摘要检查，以及 create-only/CAS 写入。启动占位期间不能收回或释放；领取后须确认进程及后代已终止。私有数据不进入 Project Files、工作区归档或普通日志。
4. Runner 启动只卸载已识别的自身旧附件挂载；繁忙挂载中止清理。启动模式由显式 `startupMode` 决定，与附件无关；默认普通服务仍执行 readiness 检查，一次性进程保留实际退出状态。
5. `/health` 分别声明可选 `processPrivateFiles` 和 `processStartup` 能力；日常测试命令与镜像检查接入该功能验证。所有文件 RPC 仍在已有 control-plane token 校验之后。

Runner 仅执行通用进程、文件与隔离规则，不识别账号、认证 JSON、Coding CLI、流水线业务结果。账号归属、插件启用、Invocation 权限及存储配额由后续配套宿主核验；同一获准进程及其子进程仍可读取自身附件，不宣称能对该进程内部的代码隐藏凭据。

## 审查中修正的遗漏

- **镜像验收健康契约未同步。** Runner 返回新 capability，但 `poc_validate.py` 严格匹配旧响应，导致完整测试入口失败；现已补齐，真实 HTTP 健康契约测试通过。
- **验证入口未接入。** 私有文件单测原先未进入 `test:nsjail-runner`，真实探针也未打包或由 `check-image.cjs` 执行；已统一接入。
- **容量探针可能把单文件限制当成总容量。** 原探针写一个大文件，和镜像检查的 2 MiB `RLIMIT_FSIZE` 冲突。现改为多个 1 MiB 文件，核对 tmpfs 总容量并要求 `ENOSPC`；另独立验证 4 MiB 精确边界与超限拒绝。
- **旧挂载路径转义。** Linux mountinfo 对空格、制表符、换行及反斜杠转义；原路径比较会漏掉这类状态根下的附件挂载。已解码内核规定的四种转义并加入回归，依然仅处理原安全目录与规定 ID 形态。
- 补充启动绑定、缺失/错误句柄、重复领取、启动占位、活跃子进程、幂等释放、mount 失败、繁忙挂载及普通进程兼容测试。私有错误类型加入 Runner 错误响应函数的类型声明。

文件隔离验证通过。随后通用性复核发现的执行语义耦合，已按用户“请修复”的要求消除；以下是修复后的审核范围。

### 通用性复核：已修复执行语义耦合

此前 `start_service` 依据 `privateFiles` 是否存在决定提前退出是否算 readiness 失败，甚至可能绕过显式 port/readyPattern。现已改为 SDK 共享的 `SandboxManagedServiceStartupMode`：

- 省略或 `service`：保留普通服务的端口、日志或默认等待就绪规则。有无附件均不得绕过检查；等待期间退出也会报告启动失败。
- `process`：不等待服务就绪，返回可观察的运行或退出状态，保留 0 与非 0 退出码，不把退出码等同业务验收结论。
- `process` 同时声明有效 port/readyPattern，或传入非法模式时，在占位、领取附件和启动子进程之前拒绝。
- 私有文件仅参与挂载、封存、收回和释放。没有插件名、Coding CLI、命令文本或认证文件名称分支。

这是对本批平台修复的显式契约补充，不重写已提交的 3A。新 Runner 宣告独立 `processStartup` capability；宿主已同步补齐能力校验、模式转发，以及 Invocation / 插件后台操作明确选择 `process`。进程模式没有附件时也不因原环境丢失而创建替代环境重放。

**批次边界：** 本批暂存 SDK 契约、Runner 和相应文档/测试，共 15 文件。上述宿主配套实现、错误翻译及宿主测试位于同一 Xpert worktree，已修改并验证，但保持未暂存，随第 4 批整体审核。3B 提交本身不会启用宿主消费者；部署时须配套升级。LoopFactory 无业务代码修改。

## 确切暂存文件

以下 **15 个文件全部属于 Xpert 仓库**，路径相对上述 worktree。合计 856 行新增、7 行删除。

```text
.changeset/explicit-process-startup.md
.changeset/nsjail-process-private-files.md
.deploy/nsjail-runner/Dockerfile
.deploy/nsjail-runner/README.md
.deploy/nsjail-runner/check-image.cjs
.deploy/nsjail-runner/poc_validate.py
.deploy/nsjail-runner/private_files.py
.deploy/nsjail-runner/runner.py
.deploy/nsjail-runner/test_private_files.py
.deploy/nsjail-runner/test_runner.py
.deploy/nsjail-runner/test_service_startup.py
.deploy/nsjail-runner/verify_private_files.py
package.json
packages/plugin-sdk/docs/sandbox-runtime-processes.md
packages/plugin-sdk/src/lib/sandbox/managed-service.ts
```

根 package.json 仅增加测试入口，不改变依赖。Changeset 声明 NsJail Runner minor、SDK minor，及共享 SDK 变更要求的 API/UI patch；本批没有发布包、镜像或更新正在运行的服务。

## 本次验证与限度

| 验证 | 结果 |
| --- | --- |
| `corepack pnpm run test:nsjail-runner` | 8 组，105 项通过、9 项跳过；跳过的是现有跨 UID/Linux 工作区身份测试在 macOS 下的环境条件 |
| Linux 定向单测 | 18 项通过：私有文件 12 项、启动模式 6 项；覆盖软链接/硬链接/FIFO、路径、摘要/CAS、大小、单次领取、旧挂载清理，以及启动模式与附件交叉验证 |
| SDK 类型检查 | `tsc --noEmit --incremental false` 通过 |
| 宿主配套定向回归（第 4 批工作区） | 6 个 suite、54 项通过；含旧 Runner 无能力时在发起启动请求前拒绝、模式转发、普通服务兼容、无附件进程不重放及两类宿主调用方的模式选择。这是配套工作区验证，不表示宿主代码已纳入本批暂存 |
| 独立 Runner 真实探针 | 有/无附件的进程均保留 0/7 退出码，冲突请求在领取前拒绝，未就绪服务一致失败；私有挂载不可被普通 exec 看到；64 MiB tmpfs、4 MiB 通道、运行中禁止读取、领取后禁止写入和复用、取消后 sleep 子进程消失、释放和旧 generation 拒绝全部通过 |
| 镜像探针健康检查 | 使用实际 Runner HTTP 响应通过修正后的 `PocProbe.check_health()` |
| 源码与清理 | 实测 Runner、私有文件、探针及健康检查源码 SHA-256 与暂存前源码一致；临时容器已删除，没有共享业务卷或发布宿主端口 |
| 暂存检查 | 完整 pre-commit 检查通过，包括应用 Changeset、格式与静态边界；15 个暂存 blob 与审核清单及工作区一致，本批已按批准内容提交 |

真实探针使用现有本地基础镜像只读挂载本批源码，没有完整重建 Dockerfile 或运行全部镜像发布检查。采用 Docker Desktop 支持的本地模式：临时容器限 1 GiB/1 CPU，每 Jail cgroup v2 关闭；实际私有挂载与进程取消已测，但不能代替生产 Linux 的 cgroup v2/OOM/密度及完整镜像验收。共享 Runner、API、数据库和账号均未修改或重启。

宿主每次操作授权、配额策略、独立插件操作和认证材料持久化不属于本批验收结论，留在第 4 批及 LoopFactory 插件批次。旧账号与正在运行的用户业务不受本次隔离测试影响。

建议提交标题：`feat(nsjail): isolate process-private file attachments`。本批已获批准并提交，未推送远端。
