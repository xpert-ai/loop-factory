# 项目运行看板与原生流水线入口

状态：已实现并完成本地安装后看板、精确运行/执行导航及返回恢复验收；其他场景边界见实施验收记录。

## 用户与主流程

项目成员在 LoopFactory 助手工作台选择自己可读的项目，查看需要人工处理的节点、当前工作状态及历史执行结果，再进入该项目的原生 Pipeline 处理具体运行。入口不启动、重试、接受或发布任务。

工作台采用一个 `operations_dashboard` 远程 View。`pipeline_overview` 复用宿主现有项目 Pipeline 管理页，通过公开 `workbench.navigation.open` 的 `project.pipelines` 目标精确导航项目与 instance；不复制泳道、节点工作区或执行记录模型。此选择遵循已批准计划的公开导航优先规则。该目标按用户的 Project 权限访问；`assistant.project` 是当前助手的项目工作区，要求助手已绑定，不能用作跨场景统一入口，也不能为此自动添加绑定。

## 数据与指标

- 项目范围由可信 View actor 调用 `ProjectAccessRuntimeCapability.listReadable`；每次请求重新校验所选项目，不从 iframe 接收身份。
- 指标直接来自公开 `ProjectPipelineAnalyticsRuntimeCapability.read` 的完整授权快照。当前工作节点与业务节点均是 current rounds；执行次数按实际开始时间落入 `[from, to)` 的记录计算，提供最近 7/30/90 天选项。
- KPI 为流程实例数、需人工处理的节点、运行中工作节点及终态执行成功率。成功率保留宿主分母；无样本显示不可用，不显示 0%。
- ECharts 显示当前工作节点状态分布与历史执行结果分布。图表提供可读数值表；业务完成、执行成功均不等同正式验收。
- 运行列表使用同一 analytics 快照的 `byInstance`。浏览器只做显示筛选、分页与导航，不从分页结果计算统计。点击运行携带准确 instance ID，进入宿主当前轮次；不声称绑定了尚未取得的历史 round revision。
- 项目 SOP 从原有服务读取 exact templateRef。目录缺失不推断插件未安装，未来的文件 SOP 保持待验收。
- 实例无当前轮次、执行缺少开始时间、范围外执行等覆盖信息显式展示。没有公开证据的返工率、阶段耗时和正式交付数量不伪造。

## 页面与异常

标题栏保留项目选择和刷新。运行概览提供时间范围、指标、两张图及运行列表。点击每条记录的“打开运行”进入该实例的当前轮次，由宿主解析对应的助手。SOP 目录位于独立页签。窄屏顺序重排，列表在 iframe 内水平滚动。

使用本仓库 shadcn、Lucide、打包的 ECharts；不依赖 CDN。宿主初始化控制语言、主题与密度；切换范围清空旧结果并拒绝过期响应，不使用 Web Storage。统计与目录独立失败时允许部分展示；权限或项目列表失败时整体清空，不保留旧项目数据。刷新失败不将上次快照冒充实时数据。

## 能力边界与验收

`loopfactory-catalog` middleware 声明独立 Feature，View 以该 Feature 激活。服务和工具共用授权目录逻辑，View 只增加查询能力，客户端仅允许公开导航命令。现有发布的入口助手连接同一 middleware，无需变更其模型或业务图。

验收涵盖：跨项目拒绝、可信 actor、缺能力与部分失败、相同快照、scope 变化与迟到响应、中文/英文、主题/密度、窄屏、图表无样本、导航失败恢复，以及已安装宿主中的真实 Review instance 导航。单元/UI fixture 与真实宿主验收分别记录。

本次不改 Xpert Platform 公共接口，不增加执行权限，不实现未批准的正式接受桥接。共享 shadcn 的既有 AGPL 许可及第三方声明随本地 bundle 保留；公开发布与许可安排仍单独审核。
