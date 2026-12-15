# 新建 Coding SOP 与真实编码任务验收

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

[English](p9-coding-sop-20261209-en.md) · [SOP 功能说明](../features/zh-CN/sop-authoring.md)

2026-12-09，用户要求先验证总 Assistant 创建新的 Coding SOP，并完成实际 Coding 任务。本次使用第 7 步已发布的总 Assistant、现有 `qwen3.7-plus`、LoopFactory Codex 和本地 NsJail，在新建的独立 Coding 项目中运行。没有迁移既有 SOP，没有修改产品源码、切换模型、重新登录账号、提交代码或远程发布。

**结论：真实编码与包测试通过，新声明 SOP 的完整运行验收未通过。** 发布、配置和启动已发生，但实现阶段的文件证据未进入平台要求的不可变 Artifact 链路，独立验证阶段未启动。不能把子任务接受或生成文件等同于整个 SOP 完成。

## 测试任务与执行事实

任务是零依赖 Node.js ESM 包 `loopfactory-interval-normalizer@1.0.0`：导出 `normalizeIntervals(ranges)`，对安全整数闭区间排序、合并重叠和相邻区间，不修改输入；非法类型、非二元组、不安全整数和倒置区间抛出 `TypeError`。输出源码、README、测试、真实日志及本地 npm 包。

总 Assistant 读取平台原有文件 SOP 示例，自行创建 `p9-coding-intervals-20261209` 包、`coding` 组件、实现和验证阶段的声明及说明。验收操作没有代写 SOP 或业务实现。

首轮有三个实际错误：选择了不兼容的领域操作端口；沿用了示例的 `platform/general` 项目类型；为不支持正式 execution review 的 Runtime 声明了该要求。Assistant 根据校验修正端口，但发布 v1 后误选了旧 `coding_project.local` 绑定，启动因 subject 不合法被拒绝，未产生运行，随后达到 320 步上限。

验收操作在原会话提供了真实项目类型、原错误及 Runtime 能力边界。Assistant 自行修正并发布 v1.1.0，使用 `platform.document-subject@1`、`platform.file-stage-start@1` 和 `platform.file-stage@1`，配置并启动新的文件 SOP。新 SOP 保留普通任务接受与另一次独立测试的要求，没有修改既有 SOP 的门禁。**这次结果包含诊断反馈和恢复，不是无辅助的首轮成功。**

实际仅启动了这一条新 SOP，产生一次真实 Codex 实现 Invocation。首轮误选留下的旧模板绑定没有启动。最终有 2 个声明版本、2 个发布回执、2 个项目绑定和 1 次 Pipeline 运行。

## 代码与独立复测

Codex 在授权项目目录实现代码，运行 10 项测试、`npm pack` 和临时目录离线安装检查。其实际进程已成功结束，报告及结果文件已保存。

验收操作通过授权文件接口下载 6 份产物，核对原包内 4 个文件与项目源码逐字一致，再在无网络、只读挂载、非 root 的 Node.js 20.20.2 容器内直接测试原包内容：

- 包内测试：10 项通过。
- 额外独立测试：33 项通过，包括安全整数边界、非法输入、冻结输入、无共享子数组、幂等性及 200 组有限整数集合参考结果。
- 共 43 项通过、0 失败、0 跳过。额外测试由验收操作执行，**不冒充 SOP 的验证阶段**。

原包大小 1,991 字节，SHA-256：`d17e9e4357a214b466da8a2da40e01dc85674abf43dd284c89c7a70e5df9d068`。

## 未通过的链路与依据

1. **标准文件交付缺口。** 阶段助手请求 `delivery.mode=files`，但 `LoopFactoryCodex` 返回的是 `result.data` 中的文件交接描述，没有 `result.artifacts` 或完成的标准 export 回执。其实现只把 prompt 交给 CLI，没有消费标准 delivery 文件选择。平台恢复入口依赖原 `handle.runner`；该 Provider 使用 sandbox receipt，因此实际返回 `DeliveryRecoveryUnavailable`。数据中的路径和摘要不能代替宿主签发的 Artifact 引用。
2. **阶段交付契约未满足。** 普通实现任务和 summary 的 accept 决策已保存，但证据只有 `invocation_result`，没有 Artifact。文件阶段校验返回 `UNIQUE_OUTPUT_FILES_REQUIRED`，明确保留任务接受并说明 Pipeline 结果读取失败。声明要求的 `implement.md` 也没有进入阶段的不可变交付证据。`present_files` 展示现有文件不补齐这条接受链路。
3. **错误解释仍需改进。** 总 Assistant 收到 `pipeline.error` / `unknown` 后，将持续 active 解释为正常等待调度，误称实现阶段已完成。实际节点没有 completed，验证节点没有执行。需要据原始 collect 错误判断缺少证据，而非仅凭任务状态或运行未终止判断流程正常。

源码核对位置：LoopFactory `packages/coding-runtimes/src/codex.ts`、`handoff.ts`；Xpert `agent-invocation/invocation-delivery-recovery.ts`、`agent-plugin/projects/project-evidence.service.ts`、`xpert-project/commands/handlers/read-project-task-acceptance.handler.ts`。本次未绕过这些检查，也未直接写数据库修正状态。

## 收尾与下一步

保留失败、恢复、普通接受、原包和错误证据后，通过正式取消接口结束停滞的测试 Pipeline，最终 run 为 `cancelled`，并非 `completed`。真实 Codex Invocation 保持 `succeeded`，两个账号均 ready 且无占用，参考示例文件未改动。最后读取的原生 `xpert-task` Invocation 投影仍为 `unknown`，没有将该投影直接改写为成功；Pipeline 取消不代表所有历史 Invocation 投影都已修复。

优先补齐以下集成后重新验收：

- LoopFactory Runtime 对标准文件交付的处理，保存真实不可变 Artifact 引用、清晰的失败结果及不重跑编码的恢复路径。先复用公开 Project Files / Artifacts 能力；确有通用 Runtime 恢复接口缺口时，单独审核平台协议改动。
- 阶段助手遵守宿主给出的 summary、输出路径及完整交付文件清单；在宣称阶段完成前检查 Pipeline 收集结果。
- 总 Assistant 使用实际项目类型与 Runtime 能力生成声明，正确解释输出收集失败；保留模型自主规划，避免固定调用序列。
- 使用新版本重新运行同一有界任务，要求实现、独立验证和整个 Pipeline 均完成，并核对原包摘要。

**不要求把既有 Coding SOP 全部文件化。** 迁移仅在需要让 Assistant 改编某个既有流程时进行，属于可选改造。本次阻塞是新声明流程与现有 Runtime 的交付衔接问题。

身份信息、原始会话、回执、产物和日志保留在仓库外。

后续：2026-12-10 获批的六步补充已完成，新的 v1.1.0 SOP 在修正后通过实现、独立验证与全流程验收，见[新验收记录](p9-delivery-20261210.md)。本文仍记录原运行的失败，不将其追记为成功。
