# 源码基线、迁移映射与工作区记录

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-07 · 本记录保留规划期源码调查。实施前再次同步后，LoopForge 固定为 `51b28ca1e6812b9a04a0b851ee53f044d893258d`，其他公开仓库基线未变。下文原 commit 链接仍指向当时分析的代码；实施与运行结果见[验收记录](../implementation/acceptance.md)。

## 1. 公开源码基线

规划期通过独立工作树核对源码。下表固定当时的公开参考版本，当前开发入口见[开发交接](../development/handoff.md)。

| 仓库 | 分支 | 本次固定 commit | 结果 |
| --- | --- | --- | --- |
| xpert | `develop` | [`de2c261b8285`](https://github.com/xpert-ai/xpert/commit/de2c261b8285bbed77daaab430bbba20f0e27921) | 未新增提交 |
| xpert-plugins | `develop` | [`79ce69fd1280`](https://github.com/xpert-ai/xpert-plugins/commit/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a) | 快进 25 个提交 |
| xpert-data | `main` | [`6fff00f22b21`](https://github.com/xpert-ai/xpert-data/commit/6fff00f22b21ae779fa336c200ff965780310555) | 未新增提交 |
| LoopForge | `main` | [`9e7b57bbb1ac`](https://github.com/Tencent/LoopForge/commit/9e7b57bbb1aca9a263868d234f2c140901937321) | 快进 2 个提交 |

## 2. 拟迁移清单

| 来源 | 目标 | 当前包身份 / namespace | 策略 |
| --- | --- | --- | --- |
| xpert-plugins/community/apps/software-delivery | packages/software-delivery | `@community/apps-software-delivery` / `software_delivery`；0.6.12 | 等价提取，保留 requestId、2.0.0/2.0.1 模板与历史证据 |
| xpert-plugins/xpertai/apps/code-review | packages/code-review | `@xpert-ai/plugin-code-review` / `code_review`；0.7.1 | 等价提取，保留 PR/local 模板、webhook 与数据身份 |
| xpert/packages/plugins/coding-project | packages/coding-project | `@xpert-ai/plugin-coding-project` / `coding_project`；0.4.1、private | 源码提取与平台加载切换分离；P0 待审核 |
| xpert-plugins/packages/shadcn-ui 或经核对的 xpert-data 对应源码 | packages/shadcn-ui | 私有 UI 构建依赖 | 确定唯一基线、许可和可编辑来源；不跨 checkout 引用 |
| 新设计 | packages/loopfactory | 拟 `@xpert-ai/plugin-loopfactory` | 统一目录/入口；发布名前查重 |
| 新设计 | packages/coding-runtimes | 拟 `@xpert-ai/plugin-loopfactory-runtimes` | 新 CodingCLI Agent Runtime Providers；使用既有扩展点，不覆盖旧 Provider |
| 三场景中的真实共性 | 内部 contracts/services/sop-presets | 不新增平台级 registry | 出现至少两个消费者再提取 |

暂不迁移：xpert 平台引擎/授权/存储、Pro Computer/Docker 实现、agent-runtimes（使用其已有 Provider 时作为外部可选依赖）、LoopForge Go/Web 代码。新的 CodingCLI 执行方式在 LoopFactory 自己的 coding-runtimes 插件中实现，不等于迁移旧 agent-runtimes。LoopForge 作为架构和产品参考，不意味着必须复制源码。

## 3. 可复核源码索引

链接固定到本次读取的 commit；私有仓库链接需仓库访问权。以下目录/文件也均存在于对应本地 worktree。

- **xpert-data · 仓库整体与包边界**：[源码](https://github.com/xpert-ai/xpert-data/blob/6fff00f22b21ae779fa336c200ff965780310555/README.md)。
- **xpert-data · 历史提取与发布所有权**：[源码](https://github.com/xpert-ai/xpert-data/blob/6fff00f22b21ae779fa336c200ff965780310555/docs/migration.md)。
- **xpert-data · 独立开发、打包和发布**：[源码](https://github.com/xpert-ai/xpert-data/blob/6fff00f22b21ae779fa336c200ff965780310555/docs/development.md)。
- **xpert-data · Changesets linked 配置**：[源码](https://github.com/xpert-ai/xpert-data/blob/6fff00f22b21ae779fa336c200ff965780310555/.changeset/config.json)。
- **xpert · 平台改造审核规则**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/AGENTS.md)。
- **xpert · Pipeline Coordinator**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/server-ai/src/xpert-project/pipeline/runtime/pipeline-coordinator.service.ts)。
- **xpert · Pipeline Planner**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/server-ai/src/xpert-project/pipeline/runtime/pipeline-round-planner.ts)。
- **xpert · 持久化 Operation 执行**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/server-ai/src/xpert-project/pipeline/runtime/pipeline-operation-runner.service.ts)。
- **xpert · Runtime Bridge**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/server-ai/src/xpert-project/pipeline/runtime/pipeline-runtime-bridge.service.ts)。
- **xpert · Agent Runner 公开契约**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/plugin-sdk/src/lib/agent/runtime/execution-runner.ts)。
- **xpert · Agent Runtime Strategy 扩展与注册**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/plugin-sdk/src/lib/agent/runtime/strategy.ts)。
- **xpert · managed caller 限制**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/server-ai/src/model-execution/resolve-managed-runtime-actor.handler.ts)。
- **xpert · 开源默认执行验收限制**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/server-ai/src/xpert-project/review/default-project-review.environment.ts)。
- **xpert · NsJail 隔离、部署及验收说明**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/.deploy/nsjail-runner/README.md)。
- **xpert · Coding Project 现有交付规则**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/plugins/coding-project/README.md)。
- **xpert · Coding Project private 与依赖元数据**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/packages/plugins/coding-project/package.json)。
- **xpert · 平台镜像构建引用**：[源码](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/.deploy/api/build.mjs)。
- **xpert-plugins · Software Delivery 最新恢复与验收语义**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/community/apps/software-delivery/README.md)。
- **xpert-plugins · Software Delivery 版本化定义**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/community/apps/software-delivery/src/pipeline.ts)。
- **xpert-plugins · Software Delivery 开发 runtime 绑定**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/community/apps/software-delivery/src/runtime.ts)。
- **xpert-plugins · Code Review 场景定义**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/xpertai/apps/code-review/src/pipeline/configuration.ts)。
- **xpert-plugins · Code Review 发布幂等/检查**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/xpertai/apps/code-review/src/pipeline/operations.ts)。
- **xpert-plugins · Code Review 架构与 webhook/队列边界**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/xpertai/apps/code-review/docs/architecture.mdx)。
- **xpert-plugins · Agent Runtimes 能力与限制**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/xpertai/integrations/agent-runtimes/README.md)。
- **xpert-plugins · Codex App Server transport**：[源码](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/xpertai/integrations/agent-runtimes/src/lib/codex.strategy.ts)。
- **LoopForge · 产品、角色和 SOP**：[源码](https://github.com/Tencent/LoopForge/blob/9e7b57bbb1aca9a263868d234f2c140901937321/README.zh-CN.md)。
- **LoopForge · 条件路由和旧分支证据**：[源码](https://github.com/Tencent/LoopForge/blob/9e7b57bbb1aca9a263868d234f2c140901937321/docs/sop-conditional-routing.md)。
- **LoopForge · 节点调度与 Run 租约**：[源码](https://github.com/Tencent/LoopForge/blob/9e7b57bbb1aca9a263868d234f2c140901937321/internal/engine/node_execute.go)。
- **LoopForge · Provider 配置与私有 HOME**：[源码](https://github.com/Tencent/LoopForge/blob/9e7b57bbb1aca9a263868d234f2c140901937321/internal/runtime/provider_codex.go)。
- **LoopForge · Native Seatbelt/bwrap**：[源码](https://github.com/Tencent/LoopForge/blob/9e7b57bbb1aca9a263868d234f2c140901937321/internal/runtime/sandbox_process.go)。
- **LoopForge · 个人 Runner 分发**：[源码](https://github.com/Tencent/LoopForge/blob/9e7b57bbb1aca9a263868d234f2c140901937321/internal/engine/runner_dispatch.go)。
- **LoopForge · 最新 CLI subagent 生命周期**：[源码](https://github.com/Tencent/LoopForge/blob/9e7b57bbb1aca9a263868d234f2c140901937321/internal/httpapi/assistant_codex_subagents.go)。

## 4. 本次更新中影响计划的变化

- Software Delivery 已从上轮分析的 0.6.6 到 0.6.12，新增稳定 requestId 启动/恢复、context input 接线、分阶段失败回执、候选与实质验收证据校验，以及 UI 依赖/本地化修复。提取必须包含这些修复。
- Code Review 已修正 Pipeline context input 读取；新的共用 adapter 必须遵从当前公开 context，不复制旧错误接线。
- Agent Runtimes 当前 0.4.3，补齐 runtime dependencies、Codex 兼容范围和未知 launch/stop 观察处理；README 的历史最低 SDK 说明不等于本次 package peerDependencies，实施时以真实类型/制品与主机能力核对。
- LoopForge 最新两个提交包括返回工作台保留项目，以及原生 CLI subagent 派发生命周期跟踪；值得借鉴执行活动呈现，不把内部 subagent 当作业务验收角色。

## 5. 验证记录与未验证项

已核对：远端分支与本地 HEAD；规划工作树基线和干净状态；原有修改文件哈希保留；三个包身份/版本；计划中的本地文档链接与固定源码路径；平台审核项均保持未批准。

未执行：依赖安装、构建、插件 harness、浏览器、真实 CLI、NsJail 隔离、模型调用、GitHub/Gitea 写入、平台安装/升级、包发布。所有功能验收要求均是后续实施的退出条件。

文档中的 package/schema/SOP 新名称、模块目录和里程碑是拟议设计，不能作为已发布 API 或可运行命令使用。

## 6. 规划 0.2 的职责调整

按用户建议，NsJail 保持通用执行与隔离，Coding 优先通过文件交接，由 Agent/CodingAgentCLI 自主判断、验收和执行获准交付。新增[文件交接设计](file-handoff-and-agent-autonomy.md)，并同步调整总体计划、README、AGENTS 和平台审核清单。

P1 从专用 Coding 后端缩为已验证的通用执行/文件能力缺口；P2 从 NsJail 独立验收器改为可选的既有正式接受桥接。它们不再作为所有新 SOP 的预设前置。这里变更的是设计取舍，前述源码能力限制和固定 commit 记录不变；本轮没有修改或再次同步平台源码。

## 7. 规划 0.3 的 Provider 优先路线

按用户确认的方向，新的 CodingCLI 执行方式优先通过 LoopFactory 内新增 Agent Runtime Provider 实现，使用既有 `IAgentRuntimeStrategy`、注册发现、绑定和 Invocation 生命周期。增加 coding-runtimes 的拟议包边界，补充总体计划第 10.4 节的生命周期和验收蓝图。

CLI 协议与执行环境分别表达；NsJail 继续领域无关，Agent 继续自主判断与文件交付。P1 的触发条件进一步收敛为“新 Provider 接入已证明公共执行接口不足”，不再预设宿主接线改造。该调整不改变 P0 迁移审核、P2/P3 等按需审核及实施前等待批准的要求。

本次仅更新规划文件并复核现有 Strategy 源码，没有注册实际 Provider、安装插件或修改平台。固定源码基线保持不变。
