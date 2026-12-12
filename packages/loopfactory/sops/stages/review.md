# 阶段：代码审查

## 目标
对已验证的候选进行独立代码审查，生成审查结论。

## 输入
- `requirement`：原始 document subject 和通过前序证据定位的原需求文件。
- `previous`: 来自 verify 阶段的验证报告

## 必需交付文件
- `review-report.md`：独立审查发现、影响、证据和是否存在阻断项。
- `approval-request.json`：status=ready/failed/blocked、repository/baseRef/baseSha/headRef/headSha、archiveSha256、非空 requiredChecks、原需求/候选/验证 Artifact 引用及摘要、审查结果，以及仅允许 push 与创建/更新指定 PR 的请求范围。

## 操作说明
1. 读取 verification.json 并要求 status=pass；沿精确 Artifact 引用找到完整候选和原需求，核对哈希。不能仅审查报告而没有查看源码。
2. 委派独立于实现和验证的 Coding Invocation，对同一候选审查正确性、安全性和回归风险，不修改候选。
3. 有阻断发现、缺失文件或未知结果时输出真实诊断，不接受原 summary；需要修改则重新走候选、验证和审查。
4. 全部满足后生成待审批的请求文件，逐项固定目标、候选、证据和 requiredChecks。PR 标题/正文、已有 PR 编号（如有）及允许动作也应明确。禁止把 merge、发布或部署加入默认授权。

## 文件契约
- 审查必须独立于实现和验证
- approval-request.json 只是审批请求，不是授权。真实授权来自当前运行原生 human_gate 的正式批准回执，默认由当前项目 owner/manager 作出。
- 审查报告必须携带前序 Artifact 引用
- 将两个文件写入本阶段 Project 目标及本次 Invocation 交付目录，并核对实际内容与接受版本。Project 路径以项目根为基准，delivery paths 以交付目录为基准。正式接受的是原 summary。