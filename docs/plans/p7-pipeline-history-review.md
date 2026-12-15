# P7-HISTORY 0.1：原生流水线历史轮次查询修复

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-08，用户明确批准“批准 P7-HISTORY 0.1，修复并验收”，已实施并通过本地验收。仅涉及开源 Xpert 的通用 Pipeline 查询，不增加 LoopFactory 业务规则。

## 已复现的问题

真实本地软件包 Case 首轮完成返工，修订需求后创建第二轮。同一实例只有两个 Round，首轮文件及操作仍保留，但打开第一轮的原生泳道显示 0 个节点、0 条执行。

授权 `GET /api/xpert-project/:projectId/pipelines/:instanceId/graph?roundId=:roundId` 返回 `historical: true`，`nodes` 和 `tasks.executions` 均为空。只读核对同一租户、组织、项目、轮次的数据库：14 个节点仍在，全部 `disposition = superseded`，保留原任务引用及完成状态。未改库恢复展示。

源码原因已定位：`pipeline-round.service.ts` 在换轮时将旧节点标记为 `superseded`；`pipeline-query.service.ts` 查询指定轮次时却始终只选取 `disposition: active`，因此历史节点被遗漏。历史责任人显示“未记录”另由当前保守策略产生，不应使用今天的 Assistant 配置补造历史身份。

## 已实施的精确变更

1. 在 `packages/server-ai/src/xpert-project/pipeline/queries/pipeline-query.service.ts` 按已授权实例和选定 Round 构造节点过滤条件：仅当 `instance.authority === 'platform' && historical` 时包含 `active` 与 `superseded`；当前轮次及 Provider 投影的原过滤规则保持不变，`removed`、`excluded` 不纳入。
2. 继续使用原任务引用、操作归属与 execution attribution 查询历史执行和证据，不用当前轮次的数据填充旧轮次。保留历史查询禁止取消、重试及其他变更操作的规则。
3. 不修改换轮写入、调度、状态投影、账号、沙箱、SDK 或数据库 schema。已有历史记录应在更新 API 后直接可读，无迁移或数据修补。
4. 历史责任人名称/头像快照不在本补丁范围；页面继续诚实显示未记录。此次目标是恢复已有节点、真实执行和证据导航。

## 验证与回退

- 查询回归：当前轮次不混入旧节点；原生历史轮次包含保留的 superseded 节点；Provider 历史、removed/excluded 节点及空历史兼容不变。
- 归属与只读：另一 Project/租户或另一实例的 Round 不能读取；执行归属仍限定指定轮次；历史返回无可用取消/重试动作。
- 本地验收：现有数据库、原 Case、原两轮、原文件；标准重启后从公开历史入口查看第一轮节点/失败与重试记录，并导航真实执行；第二轮当前视图及完成状态不变。确认无新 Round、任务或 Codex 进程。
- 回退仅撤销查询补丁并重启 API；已有数据不变。原测试前的第一轮 API 快照、第二轮数据和文件摘要保留在受保护本地验收目录。

## 审批边界

用户要求平台变更先审核；Xpert `AGENTS.md` 要求重要平台功能变更 “obtain the user's review and explicit approval”，且已有批准仅覆盖约定范围。本查询修复超出 P0/P1/P6/P5-AUTH 的精确范围，因此先提交方案，收到本项明确批准后才修改平台。LoopFactory 的第二轮业务验收和插件部署不依赖本补丁。

## 实施与验收结果

平台变更位于既有 Xpert worktree。生产代码仅修改历史节点的查询条件，新增专用 PostgreSQL 回归文件及 changeset；没有数据库迁移、调度或前端改造。

- **定向测试：10 项通过。** 其中 4 项新增检查覆盖真实换轮后的历史节点/执行、removed/excluded 与当前轮次过滤、Project/租户/组织/实例归属及撤权、Provider 历史兼容；另 6 项为共享夹具的终态凭据、拒绝及人工等待生命周期检查。测试使用新建隔离数据库，运行后清理，仅清理本次临时测试库。
- **现有本地数据：** 标准 API 重启后，第一轮接口恢复 14 个原节点与 9 条原执行，ID 集合与换轮前保存的快照完全一致；8 条 Assistant 执行目标均返回准确的 Project/TaskExecution/AgentExecution。历史编辑、管理、取消、重试权限仍关闭。
- **拒绝路径：** 使用另一可读 Project 访问该实例，以及在该实例传入另一实例的 Round，均返回 404；没有跨范围读取。
- **浏览器：** 原生历史泳道展示 7 个已完成节点及原失败/重试标记。从独立验证的第 1 次失败和第 2 次成功分别打开详情，宿主会话面板的会话、线程、执行与接口目标逐一一致，正文加载成功；关闭后保留第一轮选择。历史责任人仍诚实显示未记录。
- **无重放：** 同一实例仍仅两轮，第二轮完成状态及执行 ID 集合不变；原两轮文件摘要核对通过，预算仍为 268/300 且无追加。两个原 Codex 程序均已退出，近期无活动执行。
- **环境：** API、Cloud、Runner 健康检查均为 200；五插件 loaded。Code Review 模板接口实际返回三个只读角色 200 步、入口 100 步；账号保持 ready 和加密存储，仍为用户授权完成时的原两条登录操作。

首次尝试复用旧 `pipeline-projection.postgres.spec.ts` 时，其 empty 布局未加载已存在的 `context` 迁移而失败，未计入通过。本补丁的 Provider 兼容改在完整迁移的 managed 夹具中独立验证通过；未扩展修改旧套件或平台 schema。此处的 10 项定向验证不代表全部 Pipeline PostgreSQL 测试已经运行。
