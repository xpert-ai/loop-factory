# 独立审查修复

读取原始 `requirement` 和 `previous` 中 regression_check 的报告。只有 regression.json 和 verification.json 均为 status=pass 才能继续。

1. 沿 Artifact 引用读取原始失败、诊断、实现、独立对照和回归日志，核对 caseId、testSha256、baseSha、headSha、archiveSha256。确认原用例前后未变，基线因目标缺陷失败，候选通过且回归无遗漏。
2. 委派独立于实现和验证的 Coding Invocation 审查同一候选的源码差异。检查根因、最小范围、正确性、安全性和回归风险，不修改候选。
3. 阻断发现、缺失文件或结果不明时保留诊断，不接受原 summary。候选变更后重新封存、验证、回归和审查。通过后才提出审批请求。

## 交付

- `review-report.md` 记录影响、证据、发现与阻断项。
- `approval-request.json` 记录 status=ready/failed/blocked、repository、baseRef、baseSha、headRef、headSha、archiveSha256、非空 requiredChecks、原缺陷和各阶段 Artifact 引用、SHA-256、字节数、PR 标题与正文及已有编号。仅请求非强制推送和创建或更新指定 PR。

分别写入项目阶段目标和本次 Invocation 交付目录，核对后才正式接受原 summary。请求不构成授权。只有本次运行的原生 human_gate 正式批准才允许后续 PR 操作，禁止合并、发布或部署。
