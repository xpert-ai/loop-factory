# 定位根因与影响范围

从原始缺陷描述和 `previous` 读取 reproduce_failure 的报告、failure-evidence.json 和日志。核对同一 baseSha、caseId、testSha256 与实际失败特征。只接受状态为 `reproduced` 的证据。

1. 在固定基线追踪失败的代码路径。通过最小实验、日志和源码验证假设，排除环境差异及无关错误，不修改基线。
2. 明确根因、最小修复边界、受影响的调用方及相关回归用例。证据不足时保留诊断并停止。新增需求另行确认，不扩大本次范围。

## 交付

- `root-cause-analysis.md` 记录可复核的现象、代码位置、证据、结论及影响范围。
- `diagnosis.json` 记录 baseSha、caseId、testSha256、根因、允许范围、非空的回归用例和预期，以及复现阶段各 Artifact 的引用、SHA-256 和字节数。

将两份文件写入项目阶段目标和本次 Invocation 交付目录，核对内容后才接受原 summary。禁止远端写入。
