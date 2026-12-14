# 独立验收实际目标

1. 由不同于操作助手的验收助手执行。读取 `requirement`、`previous` 中已接受的 operation.json、operation.log 及引用的计划和批准记录。核对不可变 Artifact 引用、摘要和字节数，确认 operationId 对应获批的 runId、roundId、targetId 和候选包且操作成功。禁止重复操作。
2. 独立查询实际目标，核对已安装的 packageName、packageVersion 和 sha256 与获批原包一致。逐项执行获批的 requiredChecks。在 `verification.json` 记录预期和实际结果、时间、标识、operationId 及证据引用。在 `verification.log` 保存脱敏原始记录。仅所有检查均已执行且通过时记录 status=pass。检查集为空、跳过、证据过期、无法验证或不匹配时均不得通过。
3. 失败时保留原始结果，暂不接受原 summary。验收助手不得安装或自行回滚。复核授权、触发条件和范围后，仅可交由目标已配置且明确获批的 recoveryPlan 所指定的机制恢复。否则等待人工。单独记录真实恢复结果，恢复成功仍视为交付失败。

将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。
