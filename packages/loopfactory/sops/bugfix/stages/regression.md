# 对固定候选执行回归测试

读取 verify_fix 的 `previous` 证据。核对 verification.json 为 status=pass、before=fail、after=pass，并沿引用核对 caseId、testSha256、baseSha、headSha、archiveSha256 和 diagnosis.json 中的回归范围。

1. 独立验证助手在隔离目录针对同一固定候选运行受影响模块、边界条件和相邻功能的测试。覆盖诊断中列出的每个用例，检查预期结果。不能只重复原缺陷用例。
2. 核对执行前后的候选摘要，不修改候选。测试集为空、有失败、遗漏、跳过或未知结果时保留诊断并停止，不接受 summary。所有相关测试真实通过才记录 status=pass。
3. 将三个文件写入项目阶段目标和本次 Invocation 交付目录，读取并核对后才正式接受原 summary。

## 交付

- `regression-report.md` 列出影响范围、覆盖情况、风险和结论。
- `regression.json` 记录候选身份、用例结果、状态、验证及前序 Artifact 引用、SHA-256 和字节数。
- `regression-output.log` 保留真实命令、输出与退出状态。
