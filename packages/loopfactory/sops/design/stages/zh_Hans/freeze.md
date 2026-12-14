# 记录获批版本

1. 只处理平台经 `human_approval` 的 `approved` 分支派发的原冻结任务。读取 `previous` 中已接受的评审证据，用 instanceId 和 roundId 调用 `project_get_pipeline`，确认 currentRoundId=roundId，核对 runId 和 generation。用 outputKey 读取已提交的 review_design 结果，与 `previous` 一致才可继续。文件、消息或 summary 验收记录本身不能授权冻结。
2. 阅读 review.md 和 approval-request.json，要求本轮 status=ready 且 scope=design_freeze。对照 revision.json 和已接受证据，核实 revisionId 和六份输入，重算 sha256 和字节数 size。不一致、轮次已被取代、批准无法核实或缺少原件时停止。修订后必须重新评审和批准。
3. 委派一次仅写文档的 Coding Invocation，生成 `freeze-receipt.json`。记录 status=frozen、revisionId、冻结时间、实例及运行和轮次标识、generation、关口键与批准结果、已提交评审输出的键与摘要，以及含两份评审文件在内的八份不可变 Artifact 引用。每份记录 fileName、artifactId、versionId、sha256 和 size。用轮次和关口定位平台的人工决定，禁止用评审任务的 decisionId 代替或猜测批准人。

将回执分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。冻结只引用原件，禁止重写文档、修改代码、创建 PR、部署或启动开发。后续请求可显式引用此版本。
