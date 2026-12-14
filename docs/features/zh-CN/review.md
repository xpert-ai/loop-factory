# 固定版本代码审查

[中文](../zh-CN/review.md) · [English](../en/review.md) · [Index](index.md)

核对日期：2026-12-09。以下验收结论引用既有记录，本次文档审核未重新运行业务验收。

## 本地 Git 审查

项目管理员配置正确性、安全和复核三个独立助手。用户导入固定 base/head SHA、diff、源文件与不可变摘要，使用 `code-review.local-git@1.0.0`。Pipeline 并行运行正确性和安全审查，汇总后独立复核，再按项目阻断优先级进入返工或人工确认。

审查角色只读取固定源码，不执行仓库脚本。本地场景不访问或评论 GitHub；不要求外部 CI 时标记 `not_required`，不能显示为测试通过。修改源码须创建新快照；复核报告与对应版本、轮次及执行关联。

工作台展示最终复核问题及原生执行入口。`reviewed` 只表示已有复核结论，归档仍须有权用户确认；读取不到对应授权证据时显示不可用，不用其他轮次或候选报告替代。

## GitHub PR 审查

已有 `code-review.pull-request@1.0.0` 和轻量模板，包含固定 PR、独立角色、CI/策略以及受控评论相关实现。发布评论受人工确认或明确仓库策略约束；新 HEAD 不能复用旧结论。[标准流程](sop-authoring.md) 中的独立审查由文件阶段助手执行，未接入上述评论发布流程。

## 验收范围

真实本地缺陷样例已完成三角色审查、合并问题、返工与最终报告读取。人工归档、审查工作台完整浏览器交互、真实撤权和 GitHub 评论闭环仍待验收。GitHub 自动化与持久化测试不能代替真实远端写入验收。

## 源码与验收依据

- [Review templates](../../../packages/code-review/src/templates.ts)
- [Local source](../../../packages/code-review/src/local-git.ts)
- [Publication](../../../packages/code-review/src/publication.ts)
- [Detailed behavior and acceptance](../../../docs/product-design/features/review-local.md)
- [Automation](../../../packages/code-review/docs/automation.mdx)
