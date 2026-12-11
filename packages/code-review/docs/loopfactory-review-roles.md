# LoopFactory 原生审查角色

新增 `loopfactory-review-correctness`、`loopfactory-review-security`、`loopfactory-review-verifier` 和 `loopfactory-review-entry` 模板；旧 `code-review-assistant` 不变。

每个角色是独立发布的 Assistant，有自己的直接 ContextCompression、Todo 和审查 middleware 连接。正确性与安全审查只开放固定版本上下文、diff、源码与私有报告提交；复核者额外读取上游候选问题。不开放新审查派发或工作流诊断写入工具，也不提供 Shell、合并或发布权限。

按用户确定的 Project Pipeline 架构，角色由既有原生流程的 assistant executor slots 绑定；入口不通过 External Xpert 再次调度相同工作。`loopfactory-review.suite.json` 负责独立实例安装和发布，Project 内的正确性、安全、复核 slot 仍需显式配置。配置和安装成功不表示模型、业务报告或外部交付已验收。

本地快照使用 `code-review.local-git@1.0.0`；PR 使用原 `code-review.pull-request@1.0.0` 或轻量模板。新 LoopFactory 产品目录 key 只映射这些精确版本，不重命名旧记录。Agent 报告仍通过现有 Code Review evidence adapter 交接；跨场景文件型交付尚待独立实现和验收。
