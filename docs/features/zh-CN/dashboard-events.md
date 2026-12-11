# 运行看板、通知与交付文件

[中文](../zh-CN/dashboard-events.md) · [English](../en/dashboard-events.md) · [Index](index.md)

核对日期：2026-12-09。以下验收结论引用既有记录，本次文档审核未重新运行业务验收。

## 项目看板

项目成员选择可读项目与最近 7/30/90 天，查看实例数量、待人工节点、运行中工作节点及终态执行成功率。统计来自宿主授权快照；列表分页不重新计算指标，无样本显示不可用。图表附数值表，支持中英文、主题、密度和窄屏。

点击运行进入对应项目和实例的原生 Pipeline；执行入口定位准确会话与执行。历史轮次只读，不从当前配置猜测历史责任人。看板只查询和导航；权限失败清空旧数据，部分查询失败明确展示。

## 原聊天回送与账号通知

配套宿主 P8 记录启动来源和持久生命周期事实。结束、阻塞、失败等事件作为 `pipeline_event` 上下文交给原 Assistant；Agent 自主查询当前流水线并展示结果，不固定工具顺序，不因事件获得新的执行授权。

账号通知独立于原聊天消费，点击回到获准项目和原会话；已读操作不改变 Pipeline。LoopFactory 提供封存交付文件的卡片和只读 View，下载复核权限、大小与摘要，不再次执行导出。

## 验收范围

看板、精确导航和历史轮次已有本地记录。P8 真实成功交付无需用户追问即在原聊天展示 7 个文件；授权接口取回字节与原包哈希一致，下载源码重新运行 6 项测试通过。另验证预算拒绝、失败、取消通知和重启后不重复消费。

内嵌浏览器保存附件到下载目录未成功，不能标为通过；Desktop 是隔离测试/构建而非原生安装包逐项点击。模型消费失败、撤权、忙/暂停/终止等主要由自动化覆盖。P8 通用能力归属 Xpert，不能只安装 LoopFactory 就推断宿主支持。

## 源码与验收依据

- [Dashboard](../../../packages/loopfactory/src/dashboard.ts)
- [Navigation](../../../packages/loopfactory/src/navigation.ts)
- [Delivery files](../../../packages/coding-project/src/file-delivery/delivery-view.ts)
- [Dashboard acceptance](../../../docs/product-design/features/project-dashboard.md)
- [P8 acceptance](../../../docs/acceptance/p8-events-20261209.md)
