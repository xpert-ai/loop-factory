# P5-AUTH：LoopFactory 认证所需的通用执行接口缺口

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

> 2026-12-07 · 方案 0.6 · 已移除平台账号实体、账号服务与管理 UI；剩余通用接口的具体补丁待审、未实施。
> LoopFactory 自有账号存储及 Views 在插件内；外部环境由独立扩展提供。见[账号方案](coding-agent-auth-architecture.md)及[通用扩展边界](runtime-auth-extension-design.md)。

## 1. 已移出平台改造范围

以下由 `@xpert-ai/plugin-loopfactory-runtimes` 自行实现：

- `CodingAgentAccount` 插件实体、数据迁移和受保护认证存储。
- `CodingAgentAccountService` 的登录、状态、自动解析、刷新协调、更换及退出。
- “Coding Agent 账号”管理 View、列表与登录面板、对应查询和操作。
- Codex/Claude 认证协议适配，以及各场景通过 Runtime Provider 复用账号。

复用平台现有实体注册、身份上下文、View 宿主和 Invocation。平台核心不新增 RuntimeAccount，不新增账号授权表、登录会话表、凭据租约表或 Coding 专用管理页；不扩大 Connector/Integration 的模型与权限。

插件表使用现有 `loopfactory_runtimes` namespace，通过插件 schema 生命周期管理。存储在当前数据库不意味着属于平台核心模型。插件账号及 Views 的开发不以批准旧平台账号方案为前提。

## 2. 剩余的具体接口缺口

| 已确认事实 | 插件需要的通用能力 | 平台边界 |
| --- | --- | --- |
| P1 readFile/writeFile 仅覆盖 Invocation 业务交接目录 | 受控私有附件或文件空间，用于投递、回收白名单文件；不进入 Project Files/Artifact | 宿主校验调用范围、精确环境与路径；文件语义由插件负责 |
| 当前 Coding Runtime 和 P1 进程入口绑定业务 Invocation | 账号 View 发起的受管登录进程需要可表达的作用域与恢复句柄 | 插件负责账号操作；宿主只校验可信调用上下文、插件来源、资源及环境，不创建平台登录账号实体 |

以上为源码确认的缺口，不代表新 API 已经存在。先核查其他公开执行接口能否满足；只有仍缺少的部分才形成补丁。不得为登录伪造 ProjectTask，也不在 API 宿主直接执行任意 CLI。

通用接口只需处理不透明文件、进程与可信作用域，不接受 Codex/Claude token 格式、账号表主键查询或 Coding 业务结果。私有附件与持久账号存储是不同职责：账号权威数据仍由插件持有。

已有 Connector 的内部加密方法不等于公共 Vault 接口。插件优先使用可用的公开基础或独立受保护存储配置；如果实施确实证明还缺少公共密钥能力，再单列具体证据和变更，不预先建设通用账号/秘密中心。

### 外部适配独立审核

本项不以任何外部产品存在为前提，也不承诺它们已兼容。未来扩展自行核对所属环境的 SDK、进程/文件能力、认证权限和恢复语义。它可以使用已获批的通用能力；新增实际缺口按具体平台另交审核，不反向扩大 OSS 账号方案。

[Pro 外部适配示例](pro-docker-cloud-computer-compatibility.md)保留已调查的 SDK 差异、Docker 被动重连和既有 CLI 认证公共桥接问题；这些仅属于该适配的独立工作。P5-COMPUTER 不是核心账号/View 的前置项。

## 3. 补丁必须说明的内容

- 精确 SDK/Contracts 签名、平台实现位置与 LoopFactory 消费者；保留旧 Provider 的默认行为。
- 私有文件的创建、读写、更新、回收与错误返回，及相应调用/环境边界。
- 登录进程的可信发起、独立期限、句柄保存、重启观察、取消和清理；不增加业务队列。
- 如涉及 Runner 协议、挂载、网络或资源限制，列出部署差异和恢复步骤；不泛化开放私网或任意文件。
- 合成材料边界测试与实际 NsJail 验证；外部适配自行验证它声明的执行/认证组合及配对制品加载。未知进程状态不能触发新的登录或编码执行。

Xpert 的 [AGENTS.md](https://github.com/xpert-ai/xpert/blob/de2c261b8285bbed77daaab430bbba20f0e27921/AGENTS.md) 对重要平台改造要求：

> “obtain the user's review and explicit approval. Existing approval applies only to the agreed scope.”

此要求适用于新增通用平台接口；不把 LoopFactory 自有账号实体、服务和 Views 重新归为平台核心改造。既有 P1 批准范围仍有效，超出的具体差异单独审核。

## 4. 验收与兼容

平台层验证：私有文件不进入交接空间、调用范围与路径校验、重启恢复、取消及回收、旧 Provider 兼容。平台不判断账号是否登录成功，也不解析认证更新内容。

插件层验证：管理 View 完成登录并持久化后供两个程序使用；重启/取消后复用；刷新更新、退出和更换；View 权限与敏感数据边界。详见[账号管理 Views](../product-design/features/coding-agent-accounts.md)。

保留现有数据库数据、旧 Invocation 与原执行观察能力；回滚禁用新能力并安全结束相关进程，插件保留已更新的认证材料，不恢复旧 token 或自动重放任务。

不包含 P2/P3/P4、个人 Runner 接线、远程发布或高级凭据代理。本轮只调整设计文档，没有新增平台 API、数据库表或 View 实现。
