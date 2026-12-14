# 严格按授权执行交付

1. 只处理平台从 human_approval 的 approved 分支派发的任务。读取 `requirement` 和 `previous` 中已接受的 impact.md、approval-request.json。用 instanceId 和 roundId 调用 project_get_pipeline，确认 currentRoundId=roundId，核对 runId 和 generation。用 outputKey 核对已提交的 plan_release 结果与已接受文件版本和摘要。要求 status=ready，且能核实项目所有者或管理员已正式批准该范围。申请文件、消息和 summary 均不能授予权限。
2. 每次写入前复核批准记录、expiresAt、targetId、baseline、allowedActions、allowReplace、allowRestart 和 recoveryPlan。核对上游验收结论及原包的 packageName、packageVersion、artifactId、versionId、sha256 和 size。发生变化、轮次被取代、证据缺失、授权不足或目标为 current-instance 时停止。变更后重新申请批准。禁止重新构建、打包或在宿主安装。
3. 只对指定外部目标使用获准工具及受限凭据。按获批计划、运行和轮次确定稳定的请求标识，先查询历史操作，确认未执行才提交一次。结果不明时仅凭原请求或 operationId 只读查询，禁止重放。失败时保留原错误，仅可在有效授权内按已配置且明确获批的 recoveryPlan 处理，否则等待人工。失败、已恢复或结果不明时均暂不接受原 summary。
4. 在 `operation.json` 记录实际 operationId、请求标识、计划及批准引用、包及目标标识、时间、工具结果和适用的 Git 或 PR 回执。在 `operation.log` 保留脱敏输出。禁止记录凭据。命令成功仍须独立验收目标。

将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。
