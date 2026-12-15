# Codex 本地 Runner 资源配置审核

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

状态：用户于 2026-12-07 明确批准；独立 Runner 与应用后的真实 Runner 资源/隔离验证均通过，Codex 完整任务待验收。此项是本地运行配置调整，不新增 SDK、数据库、Coding API 或 NsJail 业务逻辑。

## 已复现的问题

Codex 0.174.0 已在真实 NsJail 完成账号登录，并获得模型响应。其 `codex-code-mode-host` 在执行工具前退出；没有实现、测试或交接报告。

使用该版本公开 gRPC 协议，直接提交不调用模型、不访问凭据的 `text("probe-ok")`：

- 当前真实 jail 的 `RLIMIT_AS` soft/hard 都是 4 GiB；工具子进程因 V8 sandbox 虚拟地址预留失败而退出（SIGTRAP）。
- 相同官方二进制、相同请求，在 Runner 内独立诊断进程设 2 TiB 虚拟地址上限后成功执行。此比较未套用完整 NsJail，不冒充调整后的沙箱验收。
- 当前 Runner 配置确认启用 cgroup v2，实际内存参数为 2 GiB。虚拟地址预留不等于实际分配 2 TiB 内存。

上游有[类似 RLIMIT_AS 故障记录](https://github.com/openai/codex/issues/53091)。本次结论以本机最小复现为依据；诊断协议取自 [0.174.0 源码](https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/code-mode-protocol/src/grpc/codex.code_mode.v1.proto)。

## 建议批准的具体范围

通过本地、忽略提交的 Compose override，将现有配置项 `XPERT_NSJAIL_RLIMIT_AS_MB` 从 `4096` 调整为 `2097152`（2 TiB）。保留：

- `XPERT_NSJAIL_USE_CGROUP_V2=true`；
- `XPERT_NSJAIL_MEMORY_BYTES=2147483648`（2 GiB 实际内存上限）；
- 原 swap、进程数、CPU、文件大小、描述符、seccomp、挂载、网络隔离与进程树终止约束。

这会影响该 Runner 后续创建的通用进程，并非仅 Codex，所以不能直接作为全局默认提交。仅用于当前本地验收；正式产品的通用资源档位另行设计、审核。

## 执行与影响控制

1. 先在独立临时 Runner/测试工作区证明相同 gRPC 请求可在完整隔离中执行，核对实际 cgroup 限额和进程树终止；不改现有数据库。
2. 检查共享 Runner 的活动任务；有其他活动任务时不停止它们，等待空闲窗口。
3. 保留现有 Compose 配置、容器和运行目录的恢复依据。不得直接重建并丢失容器层中的环境状态；先核对额外文件和 CLI 安装，再确定保留原容器的切换步骤。发现新的状态迁移需求时重新说明，不推断本次授权包含数据删除。
4. 本地调整后重复普通进程、cgroup、网络私网拒绝、后代停止、Codex 文件交接验收；只有资源参数调整，不关闭任何隔离机制。
5. 账号凭据仍为每次 Invocation 的临时文件；之前执行已结束，后续真实编码尝试需要再次设备授权。应在无模型的工具预检通过后再请求登录。

## 回滚

停止本次验收的新进程，移除本地 override，恢复保留的原 Runner 配置及环境；数据库和项目文件不清空。任何结果未知的既有执行先观察，不因切换而自动重放。

原 P1 授权针对按 Invocation 授权的通用进程/文件接线。本项改变共享 Runner 的资源限制，故单独提交审核；LoopFactory 内部协议错误处理可继续独立修复。

## 本地实施事实

- 独立临时 Runner 采用原 Runner 的同一镜像和资源/网络参数，仅改变虚拟地址上限。无模型的官方 gRPC 工具请求成功执行，未使用账号凭据。
- 从实际 jail 子进程的内核 cgroup 读取：`memory.max=2147483648`、`memory.swap.max=0`、`pids.max=128`、`cpu.max=1000000 1000000`；进程 soft/hard 地址上限均为 `2199023255552` 字节。
- 同时验证宿主私网代理不可达、Runner/宿主文件和 Docker socket 不可见、只读根目录、`setsid` 且忽略 TERM 的后代停止后不再写心跳。
- 切换前确认原 Runner 无 jail/执行进程、持久控制记录均已退出。保留原容器和本地恢复快照，以独立 Compose 项目接管原本地端口；原 `.env`、数据库、项目文件与平台默认配置未改。
- 原有 13 份 Compute/Document 环境及执行控制记录在新容器内逐文件摘要相同。快照只留本机，不发布；其镜像默认 Runner token 被清空，运行时仍由本地环境注入。
- 切换后重复工具执行、真实 cgroup 限额、私网拒绝、文件隔离与后代停止，全部通过。当前只证明工具环境预检，不能代替 Codex 编码、模型与交接验收。

本机忽略提交的 override、容器身份、健康与恢复记录保存在仓库外。回滚时停止新 Compose Runner，再启动保留的原容器；不对原 Compose 执行强制重建，不删除恢复快照或控制记录。
