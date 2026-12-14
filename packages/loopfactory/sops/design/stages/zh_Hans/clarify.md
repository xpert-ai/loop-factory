# 澄清方案需求

阅读原始 `requirement` 和获准查阅的背景资料。仅就影响范围、可行性或验收的未决问题向需求方求证。澄清需求不授予实施权限。

- `requirements.md` 记录来源版本、目标、约束、排除项和假设，为每条需求分配稳定编号并写明可衡量的验收标准。
- `open-questions.json` 记录问题、影响和已有答复的来源。仍有阻断项时标记 status=needs_information。验收标准可检验且阻断项已解决时才标记 status=ready。

委派一次仅写文档的 Coding Invocation。将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact。受阻时保留记录并请求补充，不接受原 summary。就绪后才能正式接受该 summary。禁止改代码或启动开发。
