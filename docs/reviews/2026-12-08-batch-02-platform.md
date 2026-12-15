# 第二批审核：P0/P6 外置加载与任务 Runtime 通用化

> 历史记录，文中的工作树、审批和验收状态仅适用于当时的批次。当前进度见[开发交接](../development/handoff.md)。

2026-12-08。所属仓库：**Xpert worktree**，路径 `<worktrees>/loopcoding-plan/xpert`。状态：用户批准后已提交 `57f46b42bdd0430102fa57dce67fd011bde76726`，未推送；基线为第一批提交 `943a339e72b396cd6a4ac2a2539536a77c8d2cae`。

## 行为变化与审查结论

本批落实已批准的 P0/P6，未发现阻塞提交的问题。

1. **Coding Project 改为显式安装加载。** 从默认注册、插件构建列表、Docker workspace 清单和运行时装配中移除内置包；同步两份 API 锁文件的 workspace importer。通过已有安装记录恢复原包身份、配置与已发布不可变版本，不引入另一套加载机制。旧内置源码暂留作迁移参考，不在本批删除。
2. **实现任务遵循统一技能前提。** ProjectTask 原来只对三个固定 Provider 检查已有结果所声明的项目技能；现在按 `purpose.type === implementation` 执行检查，外部 Provider 与原 Provider 一致。技能补齐之前不新增重试执行，补齐后可继续；沿用已有身份授权、幂等、任务预留与结果判定。
3. **可恢复错误按实际任务用途解释。** `Unsupported` 对实现任务说明 Provider 后台派发能力阻塞；对审查任务继续提示选择支持相应 `reviewModes` 的绑定。默认未传 purpose 的任务按实现处理。保持原错误信息，不创建替代任务、不自动重放；其他权限、状态不明及传输错误继续保留原处理。

审查补充：测试中的旧产品 Provider 名称改为 `external-test-runtime`，验证平台与具体产品名称解耦；补齐默认/显式 implementation 和 review 的工具提示回归。新 review 测试最初缺少契约必填字段，在进入工具前被 schema 拒绝；补齐合法证据后重跑工具套件，24 项全部通过，生产逻辑未因该测试失败修改。

## 部署影响与范围

使用 Coding Project 的部署必须先有外部插件安装记录与可用制品，再升级到不内置该插件的 API。此变化已写入 Changeset，不能当作无需准备的替换升级。当前本地环境已按批准方案加载 LoopFactory 提供的同身份插件；本次审查没有再次部署、重启服务或改动业务数据库。

本批不修改数据库 schema、SDK、Runner、账号模型、流水线调度或 Runtime 重连协议。三个因 InvocationFactory 构造参数变化而修改的测试夹具不属于 P6，留待宿主沙箱接线批次。无关的六个远程组件构建输出未暂存。

## 确切暂存文件

路径相对 Xpert worktree，共 15 文件，85 行新增、110 行删除。

```text
.changeset/external-coding-project-task-runtimes.md
.deploy/api/Dockerfile
.deploy/api/build.mjs
.deploy/api/dependencies.cjs
.deploy/api/dependencies.test.cjs
.deploy/api/package.json
.deploy/api/pnpm-lock.build.yaml
.deploy/api/pnpm-lock.production.yaml
apps/api/src/bootstrap/index.ts
apps/api/src/bootstrap/plugins.spec.ts
package.json
packages/server-ai/src/xpert-project/plugins/project-tasks/tools/runtime.ts
packages/server-ai/src/xpert-project/plugins/project-tasks/tools/runtime.spec.ts
packages/server-ai/src/xpert-project/runtime/project-task-dispatch.service.ts
packages/server-ai/src/xpert-project/runtime/project-task-dispatch.spec.ts
```

## 本次验证

| 检查 | 结果与边界 |
| --- | --- |
| ProjectTask 派发单元测试 | 68 项通过，含五种 Provider × 两种技能阻塞来源，以及原有幂等、授权和任务约束 |
| Project Runtime 工具测试 | 24 项通过，包含本次补充的默认/显式实现与审查用途分支 |
| API 插件启动加载测试 | 24 项通过，验证默认不加载、显式安装配置、不可变已发布版本恢复及既有启动错误处理 |
| API 部署依赖装配测试 | 11 项通过，验证排除内置 Coding Project 与其他运行时装配规则 |
| API build / production 锁文件 | 两者 frozen/offline 校验通过，仅移除 Coding Project importer，无依赖版本更新 |
| 暂存检查 | diff、格式、应用 Changeset、RequestContext 导入、执行身份、TypeORM 列类型、颜色规则及权限目录检查通过；15 个暂存 blob 已记录并与工作区核对一致 |

共 127 项定向测试通过。检查在当前 worktree 运行；没有运行完整仓库测试、完整 Docker 镜像构建或 Pro 版本兼容验收，不将本批标记为生产发版就绪。上述发布验证仍需结合后续外部插件制品与 SDK 批次完成。

实际提交标题：`refactor(platform): externalize coding plugin and generalize task dispatch`。

## 提交钩子补充记录

初次钩子的嵌套 `pnpm` 落到全局 10.33，产生额外锁漂移，提交前内容核对已拦下。只恢复钩子生成的锁文件差异，再用本地 Corepack shim 固定到仓库要求的 10.24，未跳过提交钩子。

最终钩子仍对根 `pnpm-lock.yaml` 及 API production 锁各两行进行 `retry-axios@2.6.0` 的等价 peer 键规范化。已按该确切键替换逐字比对：版本、integrity、依赖关系均未变；所有业务代码与测试 blob 与批准版一致。最终提交 16 文件、89 行新增、114 行删除，额外文件仅根锁。全部提交钩子通过。这项自动元数据变化与上述功能变更分开记录。
