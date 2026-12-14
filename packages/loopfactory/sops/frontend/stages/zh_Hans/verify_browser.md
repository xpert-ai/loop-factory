# 验证真实交互、请求与视觉表现

独立验证者委派具备浏览器能力的新 Coding Invocation。沿 `previous` 从 preview.json 找到 candidate.json 和 acceptance.json，核对 Artifact 版本、SHA-256 与字节数。测试前后均在实际预览中核实 previewId、headSha、archiveSha256、buildSha256 和 expiresAt。

- `browser.json` 记录这些标识、输入 Artifact 引用、浏览器版本及各 caseId 在各视口的结果。打开真实路由，执行点击、输入和提交，核对预期与实际界面状态、错误及副作用。按约定视觉参照检查布局、溢出、裁切和遮挡，说明差异。
- `network.log` 按 caseId 记录实际请求方法、脱敏路径、状态与响应断言，预期无请求时也须核实。排除凭据、隐私内容与签名链接。
- `screenshots.zip` 按 caseId、状态和视口索引操作前后的脱敏截图。

只有截图不能通过。浏览器不可用、预览失效、用例跳过、异常请求、未处理错误或未经确认的差异均阻断验收。要求用例非空且 status=pass。将三份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。禁止修改候选版本。
