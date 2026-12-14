# 本地软件包交付

[中文](../zh-CN/package-delivery.md) · [English](../en/package-delivery.md) · [Index](index.md)

核对日期：2026-12-09。以下验收结论引用既有记录，本次文档审核未重新运行业务验收。

## 从需求到原始包

`loopfactory.package-local@1.0.0` 接收当前项目中的版本化需求。一个 Case 对应需求，Round 和执行由平台持有。六个独立助手负责开发协调、执行验证、正确性审查、安全审查、问题复核和交付。

1. 开发协调角色选择授权 Coding Runtime，派发 Project Task。Codex 自主实现、测试、打包并写入文件交接。
2. 服务核对原 Invocation、路径、大小、摘要和生产操作，将候选封存到独立目录。
3. 独立验证角色执行测试和原包安装验证；三个审查角色检查同一固定源码候选。
4. 验证需要信息时阻塞；返工结束本轮，等待完整修订需求开启新 Round。新候选须重新验证和审查。
5. 交付角色导出已经验证的原始包、源码/测试及报告，保存 manifest 和回执，不在交付时重新打包。

## 恢复与边界

入口可在当前项目自动选择唯一绑定；多个绑定须选择，明确指定的错误绑定不会被替换。启动前准备失败与启动结果未知分开返回。未知结果先查询同一请求对应的 Case/实例，不盲目重放。重复相同修订复用同一新 Round。

实现等待观察原 Invocation；协调会话被子任务通知再次唤醒时，若派发回执已封存且归属有效，只结束协调职责，不重复派发。技术重试保留原失败尝试，不等于业务返工。

交付前，系统会核对同一 Case、需求版本、流水线实例、运行和轮次，并比对当前已完成节点的候选、独立验证和复核引用。导出过程中若其中一项已被替换，旧证据不能生成成功回执。请查看当前轮次采用的结果。

重试或重新收集输出时，系统会检查封存清单及其引用的文件。`sealed_file_missing` 表示文件缺失，`sealed_file_changed` 表示内容已变化。请先核对原文件，恢复相同字节后再检查。重复回调不会重新打包或补写缺失文件。早期只列原包的回执仍可下载原包，历史摘要保持不变。

文件读取重新校验项目权限、归属、摘要和大小。当前候选单文件上限 24 MiB、总量 64 MiB；独立验证证据最多 32 个、每个 256 KiB。更大制品尚需设计。交付标记为 `agent-report-only`，不执行平台正式接受、远端推送、合并或生产发布。

## 验收范围

单插件环境已完成真实成功、缺陷触发返工、修订幂等、新 Round 全部重新审查以及原包摘要核对。12 月 9 日另验证入口参数恢复和固定 SOP 检查。完整异常/并发/预算矩阵仍待补齐；目录源码当前为 `scenario-adapter`，旧设计页的 `pending-acceptance` 已过时。

## 源码与验收依据

- [Pipeline](../../../packages/coding-project/src/file-delivery/pipeline.ts)
- [Cases and receipts](../../../packages/coding-project/src/file-delivery/store.ts)
- [Files](../../../packages/coding-project/src/file-delivery/files.ts)
- [Detailed file contract](../../../docs/product-design/processes/package-local.md)
- [Single-plugin acceptance](../../../docs/implementation/unified-first-use.md)
