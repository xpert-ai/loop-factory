# 构建可核实的临时预览

读取 `requirement` 和 `previous` 中已接受的证据，核对 candidate.json、candidate.tar.gz 和 test-output.log 的 Artifact 版本、SHA-256 与字节数。确认 headSha 和 archiveSha256 后，委派获准的 Coding Invocation 从该归档隔离构建。禁止修改候选或部署到生产环境。

- `preview.json` 记录唯一 previewId、headSha、archiveSha256、实际提供服务的构建摘要 buildSha256、候选 Artifact 引用、不含凭据的预览地址、获准访问者范围、到期时间 expiresAt、清理负责人和在线版本核对方法。
- `build.log` 记录工具链、命令、退出码、入口页面和资源的实际检查结果及观察时间。删除密钥、签名链接和隐私数据。

按约定的访问策略核实浏览器验证者和人工审批人均能访问。仅本机进程运行或 HTTP 200 不足以通过。访问、构建身份、有效期或清理安排不明时记录 status=blocked，暂停验收。将两份文件分别写入项目指定目标和本次 Invocation 交付目录。核对两处文件和导出的 Artifact 后才接受原 summary。重建后旧检查和批准失效。
