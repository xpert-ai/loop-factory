# 本地软件包交付

[中文](../zh-CN/package-delivery.md) · [English](../en/package-delivery.md) · [Index](index.md)

核对日期：2026-12-09。以下验收结论引用既有记录，本次文档审核未重新运行业务验收。

## 从需求到原始包

`loopfactory.package-local@1.0.0` 接收当前项目中的版本化需求。一个 Case 对应需求，Round 和执行由平台持有。六个独立助手负责开发协调、执行验证、正确性审查、安全审查、问题复核和交付。

1. 开发协调角色选择授权 Coding Runtime，派发 Project Task。Codex 自主实现、测试、打包并写入文件交接。
2. 服务核对原 Invocation、路径、大小、摘要和生产操作，将候选封存到独立目录。
3. 独立验证角色执行测试和原包安装验证；三个审查角色检查同一固定源码候选。
4. 验证需要信息时阻塞；返工结束本轮，等待完整修订需求开启新 Round。新候选须重新验证和审查。
5. 交付角色导出已经验证的原始包、源码/测试及报告，保存 manifest 和回执，不在交付时重新打包。

## 恢复与边界

当前项目只有一个匹配的绑定时，入口会自动选择。多个绑定须明确选择，指定错误时不会自动替换。重试同一 `requestKey` 时，标题、绑定和完整的初始需求必须与首次请求一致。即使 Case 已返工，也会核对首轮需求。原文件缺失时，重试不会补写。启动结果未知时，先查询原请求对应的 Case 和实例，避免重复启动。

用 `file_delivery_get` 查看已保存的需求版本（`revision`）和当前轮次（`roundSequence`）。只有轮次序号和输入摘要都与已保存的需求匹配时，`requirementState` 才为 `current`。尚未关联实例或无法确认当前轮次已采用该需求时，状态为 `unconfirmed`。查询不会推进流水线。

返工返回 `file_revision_unconfirmed` 时，先查询原 Case。若提示权限不足，请报告权限问题。上一版尚未确认时，`file_revision_pending` 会阻止跳到下一版。获准重试时，沿用原 `expectedRevision` 和完整的修订后需求。若当前轮次已采用该版本，重试直接返回该轮次，不再请求新一轮。

`file_delivery_get` 中的 `nativeModelBudget` 反映整个实例在平台上的原生模型调用和令牌用量，不含外部 Coding CLI 用量。`admissionBlocked` 表示当前无法接收新调用，预留额度也可能造成这一状态。只有当前轮次存在未解除的 `MODEL_BUDGET_EXCEEDED` 阻塞时，查询才提示 `report_model_budget_blocker`。请向用户说明情况。查询不会调整额度或自动重试。

实现阶段只跟踪原 Invocation。取消时核对操作、派发回执和调用范围。即使需求换版，仍可查询原执行的停止结果。执行身份与回执不符或停止凭据相互矛盾时，状态保持 `unknown`，不得据此另派任务。收到成功状态但缺少执行结果时，也不会封存新候选。

协调会话被子任务通知再次唤醒时，若派发回执已封存且归属有效，只结束协调职责，不重复派发。技术重试保留原失败尝试，与业务返工分开记录。

交付前，系统会核对同一 Case、需求版本、流水线实例、运行和轮次，并比对当前已完成节点的候选、独立验证和复核引用。导出过程中若其中一项已被替换，旧证据不能生成成功回执。请查看当前轮次采用的结果。

重试或重新收集输出时，系统会检查封存清单及其引用的文件。`sealed_file_missing` 表示文件缺失，`sealed_file_changed` 表示内容已变化。请先核对原文件，恢复相同字节后再检查。重复回调不会重新打包或补写缺失文件。早期只列原包的回执仍可下载原包，历史摘要保持不变。

文件读取重新校验项目权限、归属、摘要和大小。当前候选单文件上限 24 MiB、总量 64 MiB；独立验证证据最多 32 个、每个 256 KiB。更大制品尚需设计。交付标记为 `agent-report-only`，不执行平台正式接受、远端推送、合并或生产发布。

## 验收范围

单插件环境已完成真实成功、缺陷触发返工、修订幂等、新 Round 全部重新审查以及原包摘要核对。12 月 9 日另验证入口参数恢复和固定 SOP 检查。完整异常/并发/预算矩阵仍待补齐；目录源码当前为 `scenario-adapter`，旧设计页的 `pending-acceptance` 已过时。

## 源码与验收依据

- [Pipeline](../../../packages/coding-project/src/file-delivery/pipeline.ts)
- [Cases and receipts](../../../packages/coding-project/src/file-delivery/store.ts)
- [Files](../../../packages/coding-project/src/file-delivery/files.ts)
- [Detailed file contract](../../../docs/product-design/processes/package-local.md)
- [Single-plugin acceptance](../../../docs/implementation/unified-first-use.md)
