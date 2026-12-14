# 既有交付模块与实现边界

[中文](../zh-CN/existing-delivery.md) · [English](../en/existing-delivery.md) · [Index](index.md)

2026-12-14 更新了 Coding Project 正式接受与 Software Delivery 回执恢复说明。下文的业务验收结论沿用既有记录。真实 PR、CI、合并和发布仍需单独验证。

## Coding Project

现有 `coding_project.delivery@1.0.0`、`@1.1.0` 与 `coding_project.local@1.0.0` 模板包含实现任务、独立执行评审、正式接受和受控交付相关逻辑。使用时须提供支持这些语义的授权 Runtime；本地包文件 SOP 的报告通过不能替代这些条件。

每个阶段都需要 Xpert 的正式接受决定和独立执行评审。插件在封存前回读决定，在收集阶段结果时再次核验。新回执的摘要包含任务版本、接受决定、阶段会话、评审执行及报告摘要、全部制品版本。旧回执沿用原引用，并核对旧记录中已有的字段。若接受已撤回或上述内容发生变化，原记录仍可按权限查看，阶段不能据此完成。报告的业务结论由协调者判断。

发布已接受任务时，准备阶段须复用原包字节。原任务有开发清单时还要核对包名和版本。没有该清单的旧任务须提供同名、同摘要的原包。明确退回返工后可以产生新候选，并重新走评审与批准流程。

本地模式以本地接受结束。发布模式下，项目所有者或管理员在人工关口批准指定候选。当前实例的安装证明须匹配本次批准和包请求。Git 交付前，系统再次核对开发和部署两个阶段的接受决定。

## Software Delivery

现有目录引用 `software_delivery.delivery@1.1.0`。模块实现需求评估与人工关口、开发任务及固定 PR 自测回执、独立源码审查、CI/分支保护检查、合并及精确提交发布证据、在线版本核对与结果视图。Gitea 集成、项目仓库配置及原回执恢复代码已存在。

实现将审查结论、自测、CI、合并和在线版本作为不同证据；候选 SHA 改变必须重新审查。不确定远端结果先回读，不能用技术重试伪装业务新轮次。实际写入受对应授权与治理策略约束。

恢复时，系统核验同轮开发者、评审者及各次已记录结果的摘要。评审必须对应同一 PR、候选提交和基线。审批写入后，须在仓库中读到独立身份对该提交的有效批准。系统按状态 ID 选取指定检查的最新结果，并核对发布者。发起合并前再次检查分支保护、CI、审批与 PR 当前状态。最后一次读取和写入之间仍有时间差，仓库端须继续执行分支保护。

检查审批或合并结果时只读远端。若审批尚不可见或 PR 仍未合并，操作保留原回执键并返回 `unknown`。若 PR 已合并，系统直接记录读取到的合并提交。发布状态和在线版本必须对应这次合并，且前一步回执的阶段、PR 和候选提交须一致。

## 可声明的范围

以上属于已有源码能力和继承的场景模块，不等于单插件/NsJail 环境中完整 PR→CI→合并→发布已验收。模块 README 仍包含抽离前版本与 Computer 部署叙述，应作为历史参考；当前统一入口以目录源码和本组文档为准。

[声明式标准包](sop-authoring.md) 提供 design、feature-pr、bugfix、frontend 和 release，沿用平台文件阶段与人工关口。design 在冻结文档后结束。frontend 要求可核实的临时预览、真实浏览器验证及人工预览确认。三个 PR 流程的真实远端交付仍需验证。release 只交付人工批准的指定包到指定外部目标，随后独立验收。实际安装仍待验证。当前实例安装沿用 Coding Project 的平台安装节点。

## 源码与验收依据

- [Current template references](../../../packages/loopfactory/src/catalog.ts)
- [Coding delivery](../../../packages/coding-project/src/delivery.service.ts)
- [Software pipeline](../../../packages/software-delivery/src/pipeline.ts)
- [Software runtime](../../../packages/software-delivery/src/runtime.ts)
- [Forge integration](../../../packages/software-delivery/src/forge.ts)
- [Detailed module behavior](../../../packages/software-delivery/docs/delivery.md)
