# 明确页面与交互要求

阅读原始 `requirement`、设计依据和获准的仓库范围。实现前确认有获准的临时预览环境，评审人能访问，真实浏览器能观察请求。能力缺失或范围不清时记录 status=blocked，解决前不接受原 summary。

- `pages.md` 记录路由、角色、测试数据、导航、响应式布局，以及加载、空白、失败和成功状态。标明视觉参照和允许的偏差。
- `acceptance.json` 固定 repository、baseRef、baseSha、headRef、非空 requiredChecks、目标浏览器、视口和回归用例。每个场景分配 caseId，列出前提、步骤、预期界面、请求方法、路径、响应和副作用，或明确不应发起请求。包含键盘、焦点、可访问名称、对比度和重排标准。

委派一次 Coding Invocation，将两份文件分别写入指定的项目目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。使用模拟测试数据，证据中禁止包含凭据或签名链接。
