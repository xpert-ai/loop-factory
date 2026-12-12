# 阶段：交付回执

## 目标
汇总所有阶段的输出，生成完整的交付回执。

## 输入
- `requirement`：原始 document subject。
- `previous`: 来自 create_pr 阶段的 PR 创建结果

## 必需交付文件
- `delivery-receipt.json`：status=delivered、精确候选/PR/head 身份、批准回执、各阶段 Artifact 引用与 SHA-256/字节数、CI 检查和其观察时间。
- `delivery-report.md`：需求与实际交付的对应关系、测试与审查摘要、PR 地址、限制与未完成项。

## 操作说明
1. 沿 pr-receipt.json 的精确引用读取原需求、候选、验证、审查、审批和 CI 证据；检查链路完整，不能只信前一阶段的成功文字。
2. 核对各阶段的 repository/base/head/candidate 摘要一致，以及固定 requiredChecks 均有本次 head 的成功记录。缺失、矛盾、失败或未知时阻断，不生成 status=delivered。
3. 委派独立的本地报告子任务生成两个交付文件，不在报告阶段重跑编码、push、修改 PR、合并、发布或部署。
4. 读取两份真实文件并正式接受原 summary，让平台推进至 delivered。不要自行伪造 Pipeline 已完成状态。

## 文件契约
- 交付回执必须包含完整的证据链
- 明确候选、Project 阶段副本和 Invocation 交付路径的不同基准
- 当前远端闭环未验收，不能把局部本地成功描述为完整 feature-pr 成功
- 两份文件必须出现在本阶段 Project 目标及 Invocation 交付目录；分别使用项目根和交付根作为路径基准。报告明确观察时点，不承诺远端状态永不变化。