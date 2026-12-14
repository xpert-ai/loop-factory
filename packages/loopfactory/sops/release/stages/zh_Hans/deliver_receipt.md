# 签发发布回执

1. 读取 `requirement` 和 `previous` 中已接受的 verification.json、verification.log。沿引用核对原始候选、上游验收、approval-request.json、human_approval 正式决定和 operation.json。检查 Artifact 版本、摘要和字节数。逐项核对 runId、roundId、packageName、packageVersion、artifactId、versionId、sha256、size、targetId 和 operationId。
2. 要求操作在获批范围内成功，独立验收覆盖所有 requiredChecks 且 status=pass。证据缺失、失败、结果不明、轮次被取代或已恢复时停止，保留诊断，暂不接受原 summary，禁止签发成功回执。
3. 在 `release-receipt.json` 记录核实后的标识、真实部署回执、批准引用、证据链接和时间。仅在适用时附上实际 Git 提交或 PR 编号与链接。禁止编造回执或远端写入。在 `release-report.md` 说明影响、验收结果、偏差与剩余限制。

将脱敏后的两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。
