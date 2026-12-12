# 阶段：独立验证

## 目标
针对固定候选进行独立测试，验证其是否符合需求和验收标准。

## 输入
- `requirement`：原始 document subject；通过前序证据读取 requirements.md 和 request.json。
- `previous`: 来自 implement 阶段的候选产物证据

## 必需交付文件
- `verification-report.md`：独立验证方法、真实结果、缺口和结论。
- `verification.json`：status=pass/failed/blocked、同一 candidate 的身份/摘要、实现阶段四个 Artifact 的精确引用/哈希/字节数，以及原需求引用。
- `verification-output.log`：实际命令、测试输出和退出状态。

## 操作说明
1. 读取需求文档和候选产物证据
2. 逐一核对候选归档、candidate.json、项目候选目录和实现阶段副本与接受版本的 SHA-256/字节数。任何必需位置缺失或不一致均阻断，不能在另一副本测试通过后忽略缺失。
3. 委派与实现不同的 Coding Invocation，基于原需求独立编写边界和回归用例，在隔离测试目录复验固定候选。不得让实现者自我声明验证通过，不得从实现方测试反推期望值。
4. 测试前后检查候选未改变；不修改候选以修复失败。只在全部原验收要求满足、日志真实、status=pass 时接受本阶段原 summary。

## 文件契约
- 验证必须针对同一固定候选，不能修改它
- 验证报告必须携带前序 Artifact 引用与 SHA-256
- 真实验证必须独立执行
- 三个必需文件都写入本阶段计划的 Project 目标和本次 Invocation 交付目录。Project 路径相对于项目根，delivery paths 相对于交付目录；导出不会自动创建副本。
- 独立验证不是 execution-review 协议认证。failed/blocked 必须保留证据并停止推进，不能接受失败报告以“完成阶段”。