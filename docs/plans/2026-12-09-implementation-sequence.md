# 下一阶段实施顺序

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 后续方向已按用户要求调整为声明式 SOP、统一内置目录和总 Assistant 自主规划。通用工具由 Xpert Platform 提供；LoopFactory 为总 Assistant 配置平台工具、Coding 规划指导与模板，并提供领域执行能力。本文保留此前实施分析与待办，具体推进建议以[声明式方案](2026-12-09-declarative-sop-authoring.md)为准。新平台补充项仍待具体评审。

[English](2026-12-09-implementation-sequence-en.md) · [剩余工作清单](2026-12-09-remaining-work.md)

基线为 2026-12-09 的 LoopFactory `c4d2888`。建议下一批先做 **feature-pr 固定候选的本地验证与审查**。这个切片能回答一个决定后续实现的问题：独立验证和审查读到的内容，是否就是将要提交到 PR 的那次 Git 提交？同时可恢复远端 CI，并补验已有 Code Review 的人工归档。三个任务可以分别交付。

## 交付顺序与依赖

| 顺序 | 所属模块与交付物 | 开工条件 | 完成时可观察到的结果 |
| --- | --- | --- | --- |
| 1 · 本地候选 | Software Delivery 负责新 SOP。复用 Coding Project 的任务、文件交接能力和 Code Review 的独立角色。在新模板中把版本化需求、目标仓库、base/head、可交付的 Git 对象与审查快照关联到同一 Round | 当前配对环境和本地 Git 样例即可起步 | 普通源码改动经过独立验证与审查。能从封存候选还原相同提交及差异。换掉任一份输入后交付被阻止 |
| 2 · 创建 PR 与确认 CI | 给通过审查的候选增加人工授权、创建分支、创建 PR、回读及 CI 等待节点。建议先接 GitHub，同仓分支便于复用已有客户端 | 批次 1 的候选与报告通过，具备获准测试仓库、项目 Connector 和受信任的 CI 检查 | 人工确认后得到一个 PR。PR 的目标仓库、base、head、URL 与回执一致。指定检查在该 head 上通过才交付 PR，流程在此结束 |
| 3 · 返工与恢复 | 对同一 Case、同一 PR 支持新 Round。执行前确认远端分支仍是预期旧 head，重新绑定候选、审查、审批与 CI | 批次 2 可创建及查询 PR | 返工后同一 PR 指向新提交，旧批准失效。远端分支被别人推进时阻止覆盖。模拟写入成功但回执中断后，只读核对能找到原 PR |
| 并行 · Code Review | 先补本地审查人工归档，获准使用测试 PR 后补原计划场景 A | 已有审查模板；外部评论需要明确测试对象与对应权限 | 授权用户归档固定版本。真实 PR 路径留下精确 head、CI、批准和一条评论，再次观察评论数仍为一 |
| 并行 · 可复现构建 | LoopFactory 维护 CI，Xpert 提供匹配的 SDK 制品或兼容公共版本 | 已核对本地锁定制品；远端需要可取得同一字节的来源 | 干净 CI 通过摘要校验、冻结安装、数据库测试、构建及工作区外加载，保存运行链接。正式发布另按发布门槛验收 |

批次 1 可在本地配对 SDK 上开发。批次 2 的真实远端验收依赖实际仓库和 CI，Code Review 的“发布评论”是另一项权限。等批次 2、3 在真实环境验证后，再把 feature-pr 标为可运行。完整设计保留需求风险判断、必要的范围确认、独立验证和审查，以及交付前的授权。[总体计划 §8.2、§14](2026-12-07-loopfactory-plan.md)

## 第一批具体工作

1. **固定一个小仓库样例。** 用可读文本改动和回归测试产生 base 与 head 两个提交。新 SOP 的任务输入写明需求修订、目标仓库及基线。将可重建该提交的 Git bundle、文件摘要和审查快照放入授权的项目文件。候选包含一个删除或重命名操作，便于发现只比较最终文件内容造成的遗漏。
2. **在正常入口串起本地链路。** 允许开发者在验收项目绑定新模板并从专用入口发起 Case。使用原生 Pipeline 调度开发、验证、正确性、安全及复核角色。以同一候选生成独立验证和审查输入。预检按新 SOP 实际配置检查 Coding 来源与仓库目标。对普通用户继续显示当前可用范围。
3. **用证据判断是否进入下一批。** 提交一份本地验收记录，列出 Case/Round、base/head、Git bundle 摘要、独立验证结果、复核报告及原生执行引用。至少保留四种结果：完整候选通过；bundle 与审查 diff 不一致时阻塞；审查要求返工时留在等待状态；使用旧 Round 报告时拒绝交付。复跑已有 package-local 回归，确认其原包交付契约仍然有效。

## 复用边界

| 现有实现 | 对新 SOP 的影响 |
| --- | --- |
| 文件交付的 Case 身份、绑定筛选和角色列表带有 package-local 约定。封存时要求至少一个 package 文件，摘要覆盖候选文件及审查快照 | 复用执行归属、摘要校验及封存方法。为 PR 候选定义单独契约，用 Git 对象复核完整 base→head 差异和审查输入。[Case 与绑定](../../packages/coding-project/src/file-delivery/store.ts) · [封存](../../packages/coding-project/src/file-delivery/implementation.ts) |
| Code Review 的本地阶段支持外部 Pipeline 提供固定快照；审查角色返回按阶段封存的发现。现行包流程已有对应端口 | 在新 Pipeline 绑定相同的正确性、安全和复核阶段，保留独立验证报告及其候选摘要。[审查阶段](../../packages/code-review/src/pipeline/local-stages.ts) · [现有接线](../../packages/coding-project/src/file-delivery/pipeline.ts) |
| Coding Project 的 Git 服务要求原操作、部署证据、批准和 Connector。GitHub 客户端支持精确 PR 查询及丢回执后的核对。推送钩子只允许新建分支 | 可复用客户端查询和创建能力。为 feature-pr 单独绑定授权、仓库、候选及操作身份。批次 3 另验对预期旧 head 的原子更新，并保留原模板的新建限制。[Git 服务](../../packages/coding-project/src/git.ts) · [GitHub 客户端](../../packages/coding-project/src/git-github.ts) · [推送限制](../../packages/coding-project/src/git-process.ts) |
| feature-pr 当前无模板引用；预检的 Coding 来源检查只适用于 package-local | 新增模板、入口和预检时同步核对。来源可配置、实际执行通过和真实 PR 交付分别留证。[目录](../../packages/loopfactory/src/catalog.ts) · [预检](../../packages/loopfactory/src/preflight.ts) |

## 远端 CI 的已知阻塞

在上述提交上，两次运行均止于准备预览 SDK，当次环境中的 `LOOPFACTORY_PREVIEW_SDK_URL` 为空。只读校验确认本地 `artifacts/host-sdk/xpert-ai-plugin-sdk-3.40.0.tgz` 共 547864 字节，SHA-512 与锁文件匹配。建议先确定受审制品可供 CI 读取的 HTTPS 来源，再验证普通 CI。Release 工作流会进入 Changesets 发布流程，正式发布还需要实测公共 SDK 和匹配的最小 peer 版本。[CI 失败记录](https://github.com/xpert-ai/loop-factory/actions/runs/48256494398) · [Release 失败记录](https://github.com/xpert-ai/loop-factory/actions/runs/48256494409) · [SDK 校验](../../tools/ci-sdk.mjs) · [发布检查](../../tools/release.mjs)

## 后续安排

- **可独立补验。** P8 浏览器保存文件与 Desktop 原生导航、干净 Runner 镜像复验、账号撤权与 Runner 丢失，按对应使用场景安排。优先把候选篡改、跨项目访问、并发和写回执丢失放入 feature-pr 相关批次。
- **扩展更多 SOP。** 若目标是扩大 PR 交付覆盖面，先接 bugfix，增加修复前失败及修复后通过的证据。frontend 依赖预览环境及人工预览关口，release 依赖精确候选与目标授权。design 可独立推进，产出的冻结需求可作为后续开发输入。
- **按实际需求启动。** Claude、个人 Runner 与具体外部环境各自需要执行、认证及恢复验收。P2/P3 等平台变更等到能复现公开接口缺口时再提出。现有 Gitea 合并发布链路的回归可独立安排。[剩余事项与范围](2026-12-09-remaining-work.md)

本页给出建议顺序和验收目标。GitHub 是建议的首个远端目标。当前审核验证了源码约束、远端失败日志和本地 SDK 摘要，表中的业务场景留给对应实施批次验证。
