# 明确本次申请批准的范围

1. 读取 `requirement` 和 `previous` 中已接受的 candidate.json、acceptance.md。核验 Artifact 版本、sha256 和 size，对照原包复核上游验收决定。只读检查唯一外部目标 targetId。遇到 current-instance 时停止，改走平台已有安装流程。禁止通过本阶段安装到宿主。
2. 在 `impact.md` 记录基线版本与摘要、依赖、受影响用户、停机时间、所需权限及风险。确认交付工具能限定范围、去重并查询原请求。要求独立验收助手能访问实际目标，列出非空的 requiredChecks 和预期结果。
3. 在 `approval-request.json` 固定 runId、roundId、packageName、packageVersion、artifactId、versionId、sha256、size、证据引用、targetId、baseline、工具、allowedActions、expiresAt 和 requiredChecks。没有明确请求时 allowReplace、allowRestart 均为 false。列出目标已配置的 recoveryPlan，写清触发条件、范围和原版本，无方案则填 null。涉及 Git 或 PR 时逐项列明操作、仓库及修订版本。未列出的操作一律禁止。
4. 仅完整可核实的申请可标记 status=ready。缺少证据、范围不清或无法执行检查时请求澄清，停止并暂不接受原 summary。项目所有者或管理员须批准本次申请，规划本身不授予写入权限。

将脱敏后的两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。
