# 本地 API 事件流崩溃调查（2026-12-08）

## 故障与根因

用户手动发起本地包流水线后，API 在北京时间 11:47:14 退出，进程退出码为 1。Cloud、PostgreSQL、Redis 和 NsJail Runner 仍正常。崩溃位置为 `RedisSseStreamService.createSseStream` 的异步读取循环：`subscriber.error(error)` 访问了未定义的 subscriber。

根因是本地 worktree 的依赖身份不一致：`@nestjs/core`、`@nestjs/common`、`@nestjs/cqrs` 链接到原 Xpert checkout，worktree 却保留了一份独立 RxJS。两份版本均为 7.8.2，但 `Observable` 构造器不是同一对象。

Nest 的 `InterceptorsConsumer.transformDeferred` 使用 `res instanceof Observable` 判断需要展开的流。该判断失败后，聊天重连端点返回的 Observable 被当作普通返回值交给 `TransformInterceptor`。`class-transformer.instanceToPlain` 枚举并无参调用其 `_subscribe` 属性，导致 subscriber 为 undefined；异步读取循环随后抛出未捕获异常，终止整个 API。

这不是 Codex 退出、账号过期或沙箱内存耗尽。启动脚本随后输出的通用数据库迁移提示也不是本次退出原因。

## 本地修复

修复没有修改平台源码或 LoopFactory 业务代码：

1. 确认两份 RxJS 版本一致，将 worktree 的 RxJS 解析路径对齐到现有 Nest 依赖使用的原 checkout。原依赖目录移到仓库外保留，未删除。
2. 在受保护的本机 API 启动脚本加入构造器身份检查：业务代码与 Nest core/common/cqrs 必须获得同一个 `Observable`，否则启动前明确报错。
3. 通过原有平台启动流程恢复 API，保留现有数据库、Runner、账号及任务现场。

这是对现有本机依赖复用布局的修复，不是项目的可移植依赖安装方案；后续重装依赖必须保证整个进程解析到同一份 RxJS。启动检查用于防止同类配置再次带病运行。

## 验证

- 使用实际安装的 Nest `InterceptorsConsumer`、RxJS 和 class-transformer 构造最小复现。修复前构造器身份不同，订阅者缺失，得到同一 TypeError 和退出码 1；修复后构造器身份一致，收到完整事件，退出码 0。
- 对用户原会话中已完成的入口执行，调用真实 `GET /api/ai/threads/:threadId/runs/:runId/stream` 三次。每次 HTTP 200、正常回放 265 条事件、响应正常结束，随后 API 健康检查均通过。
- 原项目流水线页面恢复可访问。此前后台自检走非流式任务创建接口，没有覆盖这条浏览器重连路径；不能再把后台执行成功等同于完整交互路径验收。

## 原任务边界

原 Case、流水线实例、输入及执行记录均保留，未新建替代任务，也未手动重发业务操作。崩溃前仅派发了开发助手，尚无这个项目的 Codex Invocation。

恢复后原 `dispatch` 节点显示 `cancelled / blocked`，流水线仍为 active，当前接口没有提供可重试操作。这属于中断后的原流程恢复状态，不能把“API 已恢复”写成“该流水线已继续完成”。本次未绕过状态机、直接修改数据库状态或自动取消/重跑原流程。

复现、事件流回放、进程和任务现场回执保存在仓库外受保护的本地环境目录，不包含账号凭据。

## 再次准备手动验收

用户随后授权按上述建议准备重新验收。通过公开的 Pipeline cancel 接口终止原运行，回查确认 run 与 round 均为 `cancelled`，活动节点为零；原 Case、需求文件及执行历史继续保留，没有直接写库或重放业务操作。

API、Cloud、Runner 健康检查和服务来源检查通过，五个插件仍为 loaded，Codex Runtime 绑定启用，Nest/RxJS 构造器身份一致。已保存账号的 View 接口返回 `ready`、`encryptionReady: true`、`executionReady: true`。

在独立新项目运行重启后最小自检时，协调助手成功，Codex CLI 启动后返回 `You've hit your usage limit`，退出码为 1；Invocation 为 `failed/settled`，未执行文件命令，也未发起设备登录。API 持续可用。这是外部账号额度阻塞，不能由账号“已保存”或本地健康状态推断仍有调用额度；重新授权同一账号不能解决它。

原软件包需求已读回并准备为新 Case 的输入；完整软件包流水线尚未重新启动。后续需由用户补充额度、等待额度恢复或选择其他有额度的账号，再继续手动业务验收。
