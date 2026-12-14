# 独立验证同一用例由失败转为通过

从 `previous` 读取 implement_fix 的四份 Artifact。沿 candidate.json 追溯原始缺陷、diagnosis.json 和 failure-evidence.json。核对 repository、baseSha、headSha、archiveSha256、caseId、testSha256、各引用和字节数。候选目录、阶段副本或归档不一致时停止。

1. 由独立于实现者的助手委派新的 Coding Invocation，分别在两个干净的隔离目录使用原始基线与已封存候选。保持环境、命令、测试内容、输入和断言相同。
2. 重跑同一用例。基线必须因原缺陷失败，候选必须真实通过。基线通过、失败原因不符、环境故障、用例被替换或跳过、结果不稳定均不能通过。
3. 复核测试前后的候选摘要。不得修补候选。只有证据完整、before=fail、after=pass 且候选未变时才能记录 status=pass 并接受原 summary。其余情况保留 failed 或 blocked 证据并停止。

## 交付

- `verification-report.md` 给出修复前后对照、差异及结论。
- `verification.json` 记录上述身份、两次结果、状态、原始失败和候选 Artifact 引用、SHA-256 与字节数。
- `verification-output.log` 分别记录基线与候选的实际命令、环境、输出及退出状态。

在项目阶段目标和本次 Invocation 交付目录分别写入并读取三个文件。不得使用实现者的自测替代独立执行。
