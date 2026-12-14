# 审查代码并请求人工预览

读取 `requirement` 和 `previous` 中的 accessibility.json、regression.log。沿 browser.json、network.log、screenshots.zip、preview.json、候选和 acceptance.json 逐项核对已接受的 Artifact 版本、SHA-256 和大小。要求 status=pass 且覆盖全部 caseId。对照实际预览核实 previewId、buildSha256、headSha、archiveSha256 和 expiresAt。

- 委派独立于实现和验证的 Coding Invocation，检查 baseSha 到 headSha 的实际差异。在 `review-report.md` 中记录范围、行为、无障碍、安全、数据暴露、回归和证据缺口等发现。禁止修改候选。
- 仅在没有阻断项时生成 `approval-request.json`，记录 status=ready、runId、roundId、repository、baseRef、baseSha、headRef、headSha、archiveSha256、previewId、buildSha256、expiresAt、安全的预览链接、关键复验步骤、证据引用与摘要、非空 requiredChecks、PR 标题和正文以及已有编号。

请项目所有者或管理员打开此预览，核对关键路径，明确授权本次非强制推送及创建或更新指定 PR。请求本身不授予权限。预览不可用或证据冲突时停止。将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。
