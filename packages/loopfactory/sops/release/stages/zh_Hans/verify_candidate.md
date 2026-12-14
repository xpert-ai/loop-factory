# 核实已验收的原始包

1. 阅读 `requirement`，确认唯一候选包、来源 SOP 及其版本、原始运行与验收记录。用 artifactId 和 versionId 打开原始 Artifact。对照实际包内容检查 packageName 和 packageVersion，重算 sha256 和字节数 size。禁止重新构建、打包或替换候选。
2. 按来源 SOP 的要求核对每项结论对应的版本和摘要。要求平台正式接受时读取该版本的正式决定。任务摘要、构建日志或测试报告均不能补足缺失的决定。证据缺失、被撤销、有歧义或不一致时保留诊断，停止并暂不接受原 summary。
3. 在 `candidate.json` 记录上述六项标识和不可变证据引用。在 `acceptance.md` 逐项列出所需结论、来源和实际结果。禁止写入目标。

将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。证据不得包含凭据。
