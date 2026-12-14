# 最小修复与候选封存

沿 `previous` 读取 diagnose_root_cause 的 diagnosis.json、根因报告及关联的失败证据。核对原请求、范围、baseSha、caseId 和 testSha256。没有可靠复现或已确认根因时停止。

1. 委派受管 Coding Runtime，从精确基线在授权隔离目录内实施最小修复。保护用户现有改动，不改写基线、原用例、输入或断言。保留回归测试，禁止以跳过测试、弱化断言或修改预期消除失败。
2. 执行原用例及相关回归，记录结果。创建本地候选提交并核对 headSha。只允许本地工作，不推送、不操作 PR。
3. 从同一候选封存源码、测试和复验说明，核对候选目录、项目阶段副本和 Invocation 交付副本。测试失败、范围偏离或缺少证据时不接受 summary。

## 交付

- `candidate.tar.gz` 包含完整可重验候选，排除凭据、缓存、依赖目录及 .git。
- `candidate.json` 记录 repository、baseRef、baseSha、headRef、headSha、archiveSha256、caseId、testSha256、requiredChecks，以及文件清单、诊断和复现 Artifact 引用、SHA-256 与字节数。
- `fix-report.md` 说明根因、最小改动、测试和剩余风险。
- `test-output.log` 保留真实命令、输出和退出状态。

按项目根和本次交付根分别写入四个文件，读取真实内容并核对后才正式接受原 summary。任何候选变更均须重新验证、审查和审批。
