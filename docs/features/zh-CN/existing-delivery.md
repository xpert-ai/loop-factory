# 既有交付模块与实现边界

[中文](../zh-CN/existing-delivery.md) · [English](../en/existing-delivery.md) · [Index](index.md)

2026-12-14 更新了 Coding Project 正式接受与 Software Delivery 回执恢复说明。下文的业务验收结论沿用既有记录。真实 PR、CI、合并和发布仍需单独验证。

## Xpert插件开发

在编程工作台选用 `loopfactory.xpert-plugin@1.0.0`，由本地包工作台通过 `file_delivery_start` 的 `workflow=plugin` 发起。实现协调、独立执行验证、正确性审查、安全审查、审查复核和本地交付沿用文件交接流程。提交源码、测试和唯一的插件 TGZ。平台从 TGZ 读取包名和版本，登记项目制品，回读内容核对摘要后封存安装请求。

- 默认只安装新插件。更新已有插件时选择允许更新，按需启用重启。项目负责人审批指定包，安装人另行授权当前宿主上的操作。先核对安装回执和实际加载版本，再用已发布、已绑定该 Middleware 的助手发起真实请求。检查工具名、输入、返回值和持久化结果，在实测节点确认通过或退回。单凭加载成功不能确认通过。
- 仅需本地包时选择仅本地交付，发布选项留空。流程跳过宿主安装和实测，继续原有 ZIP 与独立文件交付。通用本地软件包仍有独立入口 `loopfactory.package-local@1.1.0`。
- Git 和 npm 默认均关闭。未选的渠道直接跳过。开启的渠道必须先通过宿主验收，再逐项审批。目标和授权缺失、目标发生变化或尝试向 npm 发布私有包时，流程会阻塞并保留原因。发布结果不明时应先核对远端回执。

### 发布失败与恢复

如果源码缺失、安装包无法读取，或发布请求被明确拒绝（如 HTTP 403），节点会保留失败原因。排除问题后，可按平台权限和次数限制发起新的重试。写入超时、服务端异常、上传后回读失败或回执不匹配时，结果为未知。此时请先核对远端分支或包版本及完整性。再次查看同一操作只读取记录，不会重复发布。

### 可选发布配置

宿主管理员可以让 `LOOPFACTORY_RELEASE_CONFIG` 指向宿主上受保护的 JSON 文件绝对路径。文件不能允许组或其他用户写入。数组中每项指定 `tenantId`、`organizationId`、`projectId`、`packageName`、`channel`（`git` 或 `npm`）和 `tokenVariable`。凭据只存于宿主环境。配置仅引用 `LOOPFACTORY_RELEASE_*_TOKEN` 变量名。同一项目、包和渠道只允许一个匹配目标。

Git 另需 `repository` 指向已授权的 GitHub HTTPS 仓库。只将本轮已审核的源码与测试生成独立快照分支，不更新默认分支。npm 将固定 TGZ 作为公开包发布到 npm 官方仓库，回读同版本并校验完整性。请勿在项目文件、需求或聊天中写入令牌。

## 外部 CLI 交付和历史记录

外部 CLI 目标继续使用 `coding_project.delivery@1.0.0`。原 `coding_project.delivery@1.1.0` 和 `coding_project.local@1.0.0` 已退出新建目录。保留原实例、绑定快照和验收记录，后续新建请使用 Xpert插件开发。以下说明适用于原交付流程。

每个阶段都需要 Xpert 的正式接受决定和独立执行评审。插件在封存前回读决定，在收集阶段结果时再次核验。新回执的摘要包含任务版本、接受决定、阶段会话、评审执行及报告摘要、全部制品版本。旧回执沿用原引用，并核对旧记录中已有的字段。若接受已撤回或上述内容发生变化，原记录仍可按权限查看，阶段不能据此完成。报告的业务结论由协调者判断。

发布已接受任务时，准备阶段须复用原包字节。原任务有开发清单时还要核对包名和版本。没有该清单的旧任务须提供同名、同摘要的原包。明确退回返工后可以产生新候选，并重新走评审与批准流程。

本地模式以本地接受结束。发布模式下，项目所有者或管理员在人工关口批准指定候选。当前实例的安装证明须匹配本次批准和包请求。Git 交付前，系统再次核对开发和部署两个阶段的接受决定。

## Software Delivery

现有目录引用 `software_delivery.delivery@1.3.0`。模块实现需求评估与人工关口、开发任务及固定 PR 自测回执、独立源码审查、CI/分支保护检查、合并及精确提交发布证据、在线版本核对与结果视图。Gitea 集成、项目仓库配置及原回执恢复代码已存在。

实现将审查结论、自测、CI、合并和在线版本作为不同证据；候选 SHA 改变必须重新审查。不确定远端结果先回读，不能用技术重试伪装业务新轮次。实际写入受对应授权与治理策略约束。

恢复时，系统核验同轮开发者、评审者及各次已记录结果的摘要。评审必须对应同一 PR、候选提交和基线。审批写入后，须在仓库中读到独立身份对该提交的有效批准。系统按状态 ID 选取指定检查的最新结果，并核对发布者。发起合并前再次检查分支保护、CI、审批与 PR 当前状态。最后一次读取和写入之间仍有时间差，仓库端须继续执行分支保护。

检查审批或合并结果时只读远端。若审批尚不可见或 PR 仍未合并，操作保留原回执键并返回 `unknown`。若 PR 已合并，系统直接记录读取到的合并提交。发布状态和在线版本必须对应这次合并，且前一步回执的阶段、PR 和候选提交须一致。

## 可声明的范围

以上属于已有源码能力和继承的场景模块，不等于单插件/NsJail 环境中完整 PR→CI→合并→发布已验收。模块 README 仍包含抽离前版本与 Computer 部署叙述，应作为历史参考；当前统一入口以目录源码和本组文档为准。

[声明式标准包](sop-authoring.md) 提供 design、feature-pr、bugfix、frontend 和 release，沿用平台文件阶段与人工关口。design 在冻结文档后结束。frontend 要求可核实的临时预览、真实浏览器验证及人工预览确认。三个 PR 流程的真实远端交付仍需验证。release 只交付人工批准的指定包到指定外部目标，随后独立验收。实际安装仍待验证。当前宿主安装请选用 Xpert插件开发。

## 源码与验收依据

- [Current template references](../../../packages/loopfactory/src/catalog.ts)
- [Coding delivery](../../../packages/coding-project/src/delivery.service.ts)
- [Software pipeline](../../../packages/software-delivery/src/pipeline.ts)
- [Software runtime](../../../packages/software-delivery/src/runtime.ts)
- [Forge integration](../../../packages/software-delivery/src/forge.ts)
- [Detailed module behavior](../../../packages/software-delivery/docs/delivery.md)
