# 编写可供评审的方案

读取 `requirement` 和 `previous` 中已接受的证据。找到 requirements.md 和 open-questions.json，逐一核对 Artifact 版本、sha256 和字节数 size。要求 status=ready 且没有未解决的阻断项。

- `proposal.md` 说明技术方案、组件、数据流、备选方案与取舍、依赖、迁移风险和恢复办法。
- `interfaces.md` 规定输入、输出、错误、访问规则和兼容性。接口不变时说明依据和现有边界。
- `acceptance-plan.md` 按需求编号列出前提、步骤、可观察结果和失败场景。只制定计划，不声称已执行。
- `revision.json` 分配唯一的 revisionId，引用两份输入的 Artifact 版本，并记录上述三份文档最终字节对应的 fileName、sha256 和 size。清单不包含自身摘要。评审时再从正式接受的证据取得四份文件的实际版本。

委派一次仅写文档的 Coding Invocation。将四份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact，确认无误后才接受原 summary。覆盖不全、约束冲突或摘要不符时停止。禁止修改代码、执行部署或自行批准方案。
