# 检查无障碍与回归

读取 `previous`，核对已接受的 browser.json、screenshots.zip 和 network.log 的 Artifact 版本、SHA-256 和字节数，要求 status=pass。沿引用读取 acceptance.json 和 preview.json。核实当前预览的 previewId、headSha、archiveSha256、buildSha256 和有效期。委派独立的验证 Invocation，不修改候选版本。

- `accessibility.json` 记录上述标识、浏览器证据引用和各 caseId 结果。仅用键盘走通关键路径，检查焦点顺序和可见性、对话框焦点移入与返回、角色、可访问名称、错误播报、对比度和放大及窄屏时的重排。记录方法、观察和失败项。不能仅凭自动扫描判定达标。
- `regression.log` 记录约定的相关路径、操作、预期与实际结果，以及适用的命令和退出码。

两组用例均须非空且 status=pass，任何必测项缺失、跳过、失败或结论不明均停止。预览无法访问或版本变化时停止。将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。
