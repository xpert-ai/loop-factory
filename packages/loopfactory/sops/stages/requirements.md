# 阶段：需求与验收标准

## 目标
明确业务需求、功能范围和验收标准，为后续实现提供不可变基准。

## 输入
- `requirement`: 来自 subject 的原始业务需求文档

## 必需交付文件
- `requirements.md`：完整需求、范围外事项、验收用例、验证命令和风险。
- `request.json`：本次请求的固定业务上下文，不能包含凭据。

## 操作说明
1. 读取并分析原始需求
2. 提取关键功能点和技术约束
3. 定义明确的验收标准（Acceptance Criteria）
4. 记录获准项目相对的 `repositoryPath`、`candidateDirectory`、精确 `repository`、`baseRef`、`baseSha`、`headRef` 和非空 `requiredChecks`（必需 CI 检查名称）。缺少这些业务输入时报告需要补充，不猜测真实仓库或默默跳过 CI。
5. 把原需求、约束、预期输入输出和这些字段写入 request.json。需求确认不授权远端写入；此阶段不能 push、创建 PR、合并、发布或部署。
6. 阶段助手通过普通子任务委派 Coding Runtime 生成文件，读取真实内容后正式接受原 summary。不要接受不完整或凭空生成的授权信息。

## 文件契约
- 所有节点的 `requirement` 是原始 document subject；本阶段文件通过 `previous` 的不可变 Artifact 证据传递。报告不得把二者混为一个 schema。
- 必需文件既写入平台给出的 Project 阶段目标，也写入本次 Invocation 交付目录。Project 路径相对于项目根，delivery 路径相对于交付目录；必须实际创建，不能假设导出自动复制文件。
- `result` 由平台根据正式 summary 接受与 Artifact 生成，不自行伪造证据对象。