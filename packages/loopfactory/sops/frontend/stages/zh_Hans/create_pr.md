# 写入 GitHub 前复核已批准的预览

1. 读取 `requirement` 和 `previous` 中的 review-report.md、approval-request.json，核对已接受的 Artifact 引用、SHA-256 和字节数。要求 status=ready，并核实 `human_approval` 的正式 approved 决定对应本次 runId、roundId、评审过的预览及 PR 范围。请求文件或聊天消息不授予写入权限。
2. 每次远端写入前重新打开受控预览。逐项核对获批的 previewId、buildSha256、expiresAt、headSha 和 archiveSha256，检查 repository、baseRef、baseSha、headRef 和当前远端 head。无法访问、过期、被替换或证据不符时停止。预览重建后重新验证、审查和申请批准。候选变化还须重新构建预览。
3. 仅委派具备已授权 GitHub 和 CI 能力的 Runtime。使用配置好的凭据，不记录凭据。非强制推送后核实远端 head 等于 headSha，复用匹配的 PR，确认不存在才创建。写入结果不明时先查询原操作再决定是否重试。禁止合并、发布或部署。
4. 复核 PR 的 base 和 head，检查 headSha 对应的非空 requiredChecks，要求全部 completed/success。等待、跳过、失败、缺失、取消、歧义或未知结果均阻断交付。

`pr-receipt.json` 记录实际 PR 编号、地址、仓库、base 和 head 标识、批准和预览引用、证据链与写入结果。`ci-report.json` 记录 headSha、requiredChecks、检查编号、地址、状态、结论与观察时间。`pr-report.md` 汇总操作与限制。将三份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。
