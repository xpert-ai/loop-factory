# 阶段：实现与封存候选

## 目标
根据需求文档实现功能，并生成不可变的候选产物（Artifact）。

## 输入
- `requirement`：原始 document subject 与完整业务上下文。
- `previous`：define_requirements 的不可变 requirements.md、request.json；读取实际文件并核对接受哈希。

## 必需交付文件
- `candidate.tar.gz`：完整可复验候选源码和测试，不含凭据、缓存、node_modules 或 .git。
- `candidate.json`：repository、baseRef、baseSha、headRef、精确候选 headSha、archiveSha256，以及候选文件的相对路径、SHA-256 和字节数；继承原 request 和 requirements 的 Artifact 引用与摘要。
- `implementation-report.md`：改动、测试命令、结果及未完成项。
- `test-output.log`：实际测试输出与退出状态，不能用自述成功代替。

## 操作说明
1. 读取需求文档，理解验收标准
2. 在隔离环境中实现功能代码
3. 只在获准仓库和隔离候选目录内工作，保护原有未提交内容。验证本地 baseSha 对应请求，创建本地候选提交并记录 headSha；此阶段不 push、不操作 PR。
4. 按原验收标准执行测试，将候选源码、测试和复验说明归档，计算实际字节摘要。候选目录、Project 阶段副本和 Invocation 交付副本均须实际存在并一致。
5. 有失败测试、缺失必需文件、未知执行或需求偏离时不能接受 summary。不得把重试编码作为找回原交付的方法。

## 文件契约
- 向受管 Coding Runtime 委派本次实现；阶段助手读取真实文件、测试日志和不可变 Artifact 后，正式接受原 summary，而非仅接受子任务。
- Project 路径相对于项目根；delivery paths 相对于本次 Invocation 交付目录。按平台给出的实际目标创建全部四个文件，不能把计划路径当作已存在文件。
- 后续阶段只读此固定候选。若修改候选或目标，必须重新验证、审查和审批，不能沿用旧证据。