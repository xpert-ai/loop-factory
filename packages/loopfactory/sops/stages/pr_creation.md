# 阶段：创建 PR 并检查 CI

## 目标
在获得人工授权后，创建或更新 PR 并检查 CI 状态。

## 输入
- `requirement`：原始 document subject。
- `previous`: 来自 review_code 阶段的审查报告和 approval-request.json

## 必需交付文件
- `pr-receipt.json`：真实 repository、PR 编号/URL、base/head 引用与 SHA、candidate 摘要、审批回执引用、原证据链和远端操作结果。
- `ci-report.json`：同一 headSha 的非空 requiredChecks，以及各检查的名称、状态、结论、真实 run/check ID/URL 和查询时间。
- `pr-report.md`：实际动作、检查结果和未完成项。

## 操作说明
1. 从前序接受版本读取 status=ready 的 approval-request.json，核对原需求、候选及验证证据。通过自己的 Project Task/Pipeline 引用查询当前运行的 human_approval 节点；阶段助手必须先取得并传递真实 approved 回执、所绑定证据及精确授权范围。工具不可用、回执不可读、已失效或只存在“审批请求文件”时阻断。
2. 批准必须对应本次运行、需求和固定候选。任何 repo/base/head/candidate 变化都需重新验证、审查并请求批准；阶段说明、发布动作或一句“已授权”不能代替正式决定。
3. 委派具备本次获准仓库凭据和实际 GitHub/CI 能力的 Runtime。凭据只能来自已授权配置，不写文件、不请求用户贴令牌、不从其他项目查找。没有能力就阻断，不改用宿主隐藏权限或伪造回执。
4. 检查本地候选 headSha 与固定摘要，核对远端 baseSha 和原 head 状态。仅在批准范围内做非强制推送；之后重新查询远端 head 必须等于获准 headSha。保护其他人的提交，不 force push。
5. 按精确仓库/base/head 查询已有 PR，存在则核对目标再复用；没有才按批准范围创建。写入结果未知时先查询原远端结果，不盲目重复 push/PR，也不重跑编码。
6. 查询此 headSha 的每一项 requiredChecks；全部真实 completed/success 才通过。pending、failed、missing、unknown、cancelled、skipped、同名歧义、其他 HEAD 的检查或空检查集都不能表示成功。等待时保留同一任务/请求并观察，不创建替代 Pipeline。
7. 接受 summary 前再次查询 PR head/base 与 CI，确保仍对应获准候选并记录时间。明确回执只是该时点事实，不是未来状态保证。输出文件真实、完整且目标满足后才正式接受原 summary。

## 文件契约
- 必须在获得本次精确 repo/base/head/candidate 授权后才能 push 或创建/更新 PR
- 不自动 merge、发布 npm 或部署
- CI 缺失、未知、等待、失败都不接受
- 平台普通文件阶段只收集 Artifact/正式 summary 接受，不能宣称平台自动认证 PR 或 CI
- 三个必需文件须实际写入本阶段 Project 目标和 Invocation 交付目录；前者相对于项目根、后者相对于本次交付根。不能将失败或占位回执交付后接受为成功。