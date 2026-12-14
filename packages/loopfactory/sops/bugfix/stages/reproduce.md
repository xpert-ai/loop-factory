# 在原基线复现失败

从原始 `requirement` 读取缺陷描述、实际与预期行为、复现步骤和环境。核对授权项目内的 repositoryPath、candidateDirectory、repository、baseRef、baseSha、headRef、非空 requiredChecks 和允许范围。缺少信息时请用户补充，不能猜测。

1. 在隔离环境核对未修改的 baseSha。固定用例 ID（caseId）、测试内容与输入、断言、命令、依赖版本和配置。将可重放的用例、数据及环境说明封存或记录其不可变引用，计算 testSha256。不要保存凭据。
2. 在原基线重复执行，记录真实输出、退出状态和时间，确认失败稳定且与报告一致。依赖缺失、超时和无关错误不能充当目标失败。
3. 无法稳定复现时记录 `needs_information`、尝试经过和缺少的信息，停止并请求补充，不接受 summary、不进入修复。此标记是报告结论，不能自行修改平台状态。只有复现目标失败才能标记 `reproduced`。

## 交付

- `reproduction-report.md` 记录环境、步骤、预期、实际结果和复现结论。
- `failure-evidence.json` 记录上述目标和范围、baseSha、caseId、testSha256、用例引用、命令、失败特征与状态。
- `reproduction-output.log` 保留脱敏后的原始输出和退出状态。

委派受管 Coding Runtime，在项目阶段目标和本次 Invocation 交付目录分别写入文件，路径分别以项目根和交付根为准。读取并核对真实文件后才正式接受原 summary。禁止推送、操作 PR 或发布。
