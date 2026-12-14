# 实现页面并封存候选版本

读取 `requirement`，沿 `previous` 找到 pages.md 和 acceptance.json，核对已接受的 Artifact 版本、SHA-256 和字节数。委派受管的 Coding Invocation，从 baseSha 的独立工作区完成实现和测试。保护现有工作，保持各 caseId 的预期不变。

- `candidate.tar.gz` 包含已核实的本地提交中的源码、测试、依赖锁文件和复现说明，排除敏感信息、缓存、依赖目录和 Git 元数据。
- `candidate.json` 记录 repository、baseRef、baseSha、headRef、真实且非空的 headSha、archiveSha256、文件清单、构建命令、requiredChecks 和两份输入的 Artifact 引用、摘要与大小。核实归档对应此提交。
- `test-output.log` 记录命令、测试结果和退出码，删除敏感值。

将全部文件分别写入指定的项目目标和本次 Invocation 交付目录，核对两处文件和导出的 Artifact。标识缺失、范围变化、检查失败或跳过时不接受原 summary。禁止推送或创建 PR。候选变化后重新构建预览、验证、审查和申请批准。
