# 缺陷修复到 PR

`agent-plugin:loopfactory-standard-sops:bugfix@1.0.0` 用于已授权的 Coding 项目。请从包根目录导入整个标准包，单独复制本目录会缺少共用的 PR 与交付说明。组件使用 [SOP 声明](sop.json)、[流程图](pipeline.json) 和 [配置表单](form.json)。

## 启动条件

提供缺陷描述、可重放步骤、输入、预期与实际结果、环境、修复范围和可执行的验证命令。指定项目内相对路径 `repositoryPath` 和 `candidateDirectory`、目标 `repository`、`baseRef`、`baseSha`、`headRef` 以及非空 `requiredChecks`。缺少输入先补充，不默认授予仓库写权限。

为协调、诊断、实现、验证、审查、PR 执行六个槽位配置有权读取证据并正式接受原 summary 的阶段助手。实现、独立验证和审查使用不同助手及 Coding Invocation。验证助手负责前后对照及相关回归。配置槽位不会自动证明角色独立或 Runtime 可用。

## 证据与停止条件

| 工作节点 | 成功所需证据 | 阻断示例 |
| --- | --- | --- |
| reproduce_failure | 固定 baseSha 上稳定复现，保留 caseId、testSha256、输入、断言和日志 | 缺环境、无法复现或无关失败，记录 needs_information 并请求补充 |
| diagnose_root_cause | 证据支持的根因、修复边界及非空相关回归范围 | 根因不明或需要扩展范围 |
| implement_fix | 最小修复、本地提交、候选归档、清单和测试 | 修改原断言、漏交文件或候选副本不同 |
| verify_fix | 独立重跑同一用例，基线失败且固定候选通过 | 用例或环境改变、跳过用例、基线通过、候选仍失败 |
| regression_check | 同一候选上的相关回归全部实际通过 | 空集、遗漏、失败、跳过或未知 |
| review_code | 独立审查源码与完整证据链，审批请求绑定精确候选和目标 | 摘要漂移或存在阻断发现 |
| create_pr | 本次人工作出的正式批准、真实 PR 与同一 head 的 CI 结果 | 未批准、目标变化或缺失必需检查 |
| deliver_receipt | PR、CI、审批与原失败到修复的全部证据一致 | 回执缺失或候选不一致 |

每个阶段读取原始 subject 和已接受的前序证据，向项目目标与本次交付目录写入实际文件。阻断时保留诊断，不接受原 summary。报告的 needs_information 仅表示需要补充资料，不会自动改变流水线状态。平台校验声明、收集 Artifact 并检查正式接受记录。阶段助手负责核查复现质量与业务结果。

审查通过后必须进入原生人工审批。仅项目 owner 或 manager 对本次候选的 approved 决定可进入 PR 阶段。rework 等待新 subject，cancelled 结束本次流程。禁止强制推送、自动合并、部署或发布。交付条件见[标准包说明](../README.md)。
