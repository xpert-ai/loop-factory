---
name: sop-authoring
description: Inspect, validate, diagnose, author, localize and repair Xpert SOP packages. Use for read-only checks and edits. 检查阶段行为先读实际引用的说明文件。文件阶段过人工关口后，previous 必须保持绑定前一工作节点的 result，禁止建议改接 decision。 For stage translations, open only files bound by stages.*.instructions. 工作阶段说明只读取 SOP 声明引用的原文。未引用的 stages/approval.md 不要打开或翻译，人工审批标签在 pipeline.json 中处理。
---

# SOP authoring

Use the current Project's authorized file and SOP tools. This guide applies to
ordinary declarative Agent Plugin packages, including the built-in feature-pr
example. It does not grant publication, execution or remote-delivery permission.
Read-only inspection and error explanation are also SOP authoring-domain tasks.
Apply this guide, but do not edit files when the user has only asked for diagnosis.

## Inspect stage behavior

只读检查某项行为时，先从 `sop.json` 的 `stages.*.instructions` 解析实际路径，
再用 `sandbox_read_file` 逐个读取相关阶段的说明正文，包括引用的共享文件。
例如检查人工预览到 PR 的授权时，须先读 `review_code` 和 `create_pr` 的说明，
对照 `human_approval` 的路由，才可判断批准前后各有什么检查。涉及三语一致性时
逐一核对三份原文。答复列出实际读过的路径和依据。无法读取时明确标记未核实。

### 文件阶段的审批契约

检查或修改 `platform.file-stage@1` 时，必须遵循下列平台契约。

- `human_approval` 通过 `approved` 分支控制能否调度 `create_pr`。关口和
  `create_pr` 都读取 `review_code.result`，这是正确且必需的绑定。
- 后继工作的 `previous` 只能读取前一工作节点的 `result`。`decision` 是不同类型。
  用它替换 `previous` 会导致阶段前驱校验失败。增加额外输入也不会让文件阶段
  自动核对在线预览。诊断时不得把正确绑定列为缺口或建议更换绑定、增加端口。
- 区分人工授权和实时环境。前者由平台路由控制，后者依赖执行阶段在写入前
  重新核验已批准版本。若缺少实时检查，最小改动是补全实际引用的阶段说明。
  共用文件需要独立改动时，在当前组件创建三语副本并更新 SOP 引用，保留原件。
- 回答前逐条核对建议与上述契约。只说明已读文件能够证明的事实，区分语言路径
  存在和译文已核对。只读请求不修改文件。

## Create a new SOP or add a component

用户要求新增或修改 SOP 时，流程中的“先澄清需求”“人工确认”都写进模板。
除非用户明确要求先讨论或确有业务范围、权限冲突，读完现有声明就直接写文件，
在本轮完成整包校验。沿用已给定的版本、语言和审批范围。自行选择节点名、
槽位名和交付文件名。未要求可配置项时使用空参数。不要把这些选择列为待确认问题。

When asked to create a package or component, inspect the destination first. An absent
**new** directory is expected. Create the files there with `sandbox_write_file`.
Do not require a pre-existing draft. For an addition, first read the package
manifest and the selected sibling's SOP, pipeline and form. Keep its paths,
files, identity and behavior intact. Change only the requested package metadata
and append the new manifest entry. Never borrow a draft from another directory.

Start a **new package** with a complete root `plugin.json`. Its required
`$schema` is a literal string, even for an unpublished draft. For example,
adapt the name, versions, component and path in this minimal manifest.

    {
      "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      "name": "example-workflows",
      "version": "1.0.0",
      "extensions": {
        "xpertai": {
          "version": 4,
          "pipelineTemplates": [{"key":"bugfix","path":"bugfix/sop.json"}]
        }
      }
    }

Get the current Project type from `project_pipeline_catalog`.
Its items contain previews with injected fields. Do not serialize a catalog
item. If you need an example, inspect the published source files using their
exact reference. Use live capability schemas for missing details. Write your
own workflow in the destination. Keep these files separate for new file stages.

| File | Content to write |
| --- | --- |
| `sop.json` | `schemaVersion: 1`, key, version, title, description, projectTypes, pipeline, form, stages. Each work key in stages holds **only** instructions, files and optionally requireExecutionReview. Labels belong to the graph. |
| `pipeline.json` | Use `schemaVersion: 1`, `template` and `binding` at the root. Include the full binding even for drafts. Inside `template`, give each diagram stage a key, localized label and order. Omit optional icons. |
| `form.json` | templateRef, description, assistantSlots with slot/label/description, parameters (an empty array if none). No schemaVersion. Do not copy model budgets, IDs or extra fields from the catalog. |

For platform-managed work, set `template.executionAuthority` to `platform`.
In `binding` include `templateRef`, `roleBindings`, `executorBindings`,
`parameters` (an empty object if none) and **limits**. A new file-stage
workflow can use the standard execution limits below. Preserve existing
policies. For `EXECUTION_LIMITS_REQUIRED`, supply the missing concurrency
and attempt limits. Leave model budgets and timeouts unset unless requested.

    "limits": {"maxConcurrentExecutions": 1, "maxTechnicalAttemptsPerNode": 3}

For an Assistant slot such as verifier
use `"verifier":{"kind":"assistant","roleKey":"verifier","selectionKey":null,"appointmentId":null}`
in executorBindings. Match the role key to the lane. Leave both IDs null in the
template. Xpert binds the selected assistant and its appointment together when
the project pipeline is configured. For a gate restricted to
project owners and managers the roleBindings entry under the candidateRoleKey
can be `{"kind":"human","selectionKey":"project-approver","approval":{"projectRoles":["owner","manager"]}}`.
Use the requested policy. Never broaden an existing authorization.

For each work node, track its key, predecessor evidence, role, slot, outputs and
instruction paths for each language. Use this list for the graph, SOP, form and
stage documents. Apply the localization checklist below to **new** files too.

1. Pick a package-relative prefix once. For a sole root component it can be
   empty. For a sibling under `bugfix/`, the manifest entry is
   `{"key":"bugfix","path":"bugfix/sop.json"}` in
   `extensions.xpertai.pipelineTemplates`. Inside that SOP use
   `"pipeline":"bugfix/pipeline.json"`, `"form":"bugfix/form.json"` and e.g.
   `"instructions":{"en_US":"bugfix/stages/en_US/reproduce.md","zh_Hans":"bugfix/stages/zh_Hans/reproduce.md","zh_Hant":"bugfix/stages/zh_Hant/reproduce.md"}`.
   Only the sandbox tool path prepends the Project directory. Use the identity
   table below, including both templateRefs.
2. Write complete declarations and actual stage files, then register the new
   entry in the manifest. Only reference resources you have provided. Each
   `assistantSlots[].slot` must have a matching `binding.executorBindings` key
   and work executor. Keep humans in `roleBindings`. Use localized labels and
   descriptions for every slot. Write each new stage in all requested languages
   before moving on. In each language, briefly specify inputs, actions,
   evidence and stopping conditions. Keep filenames and status codes identical.
3. Check both `schemaVersion` fields, binding limits and localized paths.
   For each new diagram stage write only key, label and order. Keep every
   form label and description within 200 characters **per language**. A
   short sentence is enough. Put procedures in the instruction files.
4. Proofread each translation before validation. In particular, use 確切、會、主體
   in Traditional Chinese and 确切、会、主体 in Simplified Chinese. Preserve
   Latin identifiers. Follow the examples below.
5. Before answering, validate the whole directory. Repair and revalidate in
   this turn until the new key and every preserved sibling appear with no
   issues. Also audit business rules and translations. Schema validation
   cannot detect wrong-language prose or inappropriate approval conditions.

### Release an accepted package

For release or installation templates, put the following checks in the
workflow. Never ask for live credentials, perform an installation or publish
anything while authoring. Use these defaults for the standard release SOP.
Use five file work nodes and a human gate.

**新增子组件先检查包根路径。** 在标准包中添加 release 时，直接按以下方式
写入 `release/sop.json`。所有路径相对于 plugin.json 所在目录。

    "pipeline": "release/pipeline.json",
    "form": "release/form.json",

每个阶段的 instructions 路径也必须以 `release/stages/` 开头，例如
`release/stages/zh_Hant/apply_release.md`。每个 diagram stage 只用
key、label、order 三个字段，省略 icon。不要猜测图标值。

**未发布的草稿也必须通过校验。** 若出现 PIPELINE_TEMPLATE_IDENTITY_MISMATCH，
先从包根解析上述引用。`"pipeline":"pipeline.json"` 会读到根组件的流水线。
修正子组件路径，再核对身份和两个 templateRef，保留原组件。若仍出现
invalid_pipeline_template，检查新流水线的 stages，删除可选 icon 后重新校验。
只读检查或重复校验相同文件不能修复错误。必须在本轮修改并重新校验，直至
valid=true、无 issues 且预览包含全部组件。仍有错误时如实报告失败。

| Work node | Slot | Required files |
| --- | --- | --- |
| `verify_candidate` | coordinator | candidate.json, acceptance.md |
| `plan_release` | planner | impact.md, approval-request.json |
| `apply_release` | operator | operation.json, operation.log |
| `verify_target` | verifier | verification.json, verification.log |
| `deliver_receipt` | coordinator | release-receipt.json, release-report.md |

1. Accept only the immutable Artifact version with its original acceptance
   evidence, including formal acceptance whenever the source SOP requires it.
   Check packageName, packageVersion, artifactId, versionId, sha256 and size.
   Do not rebuild, repackage or substitute another candidate.
2. Plan one explicit targetId and scope. Record baseline, impact, allowed
   actions, expiry, allowReplace, allowRestart and any approved recovery plan.
   Default privileges to off. Use the existing platform deployment flow for
   current-instance. Never install on the host through a generic file stage.
3. Use `human_approval` with the requested project roles. Both the gate and
   `apply_release` read `plan_release.result` as previous. Only approved leads
   to the operation. Rework awaits a new subject and cancellation stops.
   Pin the exact candidate, target and permissions. Require a verifiable
   current decision. Neither an approval request nor successful validation
   authorizes release. Recheck before writing. Stop on drift or missing proof.
4. Use an authorized external delivery tool and record its real operationId.
   Reconcile unknown results without replay. For the release binding set
   maxConcurrentExecutions and maxTechnicalAttemptsPerNode to 1.
5. Independently inspect the live target and run the approved checks. Keep
   failed evidence and withhold summary acceptance. Follow only an explicitly
   approved recovery plan, otherwise wait for a human. Recovery is not success.
   Trace real installation and applicable Git or PR receipts. Never invent
   records, expand scope, or issue a success receipt on missing evidence.

Use separate operator and verifier assistants. Keep these identities, stop
conditions, exact filenames and dual file delivery in every translation.
Use release-specific instructions even for the receipt. The PR templates
assume different inputs and never grant permission to release.

### Frontend delivery with a human preview

For a frontend-to-PR request, draft this file workflow directly. Browser
and Preview are capabilities needed **at execution time**. A missing
runtime must block execution, never template creation. Use these defaults
when adding a frontend component to the standard package.

| Work node | Slot | Evidence |
| --- | --- | --- |
| `define_pages` | coordinator | pages.md and acceptance.json with routes, expected interactions, requests, viewports and accessible behavior |
| `implement_ui` | implementer | candidate.tar.gz, candidate.json and test-output.log for a verified local commit with nonempty headSha and archiveSha256 |
| `build_preview` | previewer | preview.json and build.log with a reachable, access-controlled URL for that exact build, identity and expiry |
| `verify_browser` | verifier | browser.json, screenshots.zip and a redacted network.log for real actions, responses and visual comparisons |
| `check_accessibility` | verifier | accessibility.json and regression.log for keyboard, focus, names, contrast, reflow and regression cases |
| `review_code` | reviewer | review-report.md and approval-request.json matching the preview, reviewed diff and nonempty requiredChecks |
| `create_pr` | pr_executor | Use dedicated frontend instructions for preview revalidation, pr-receipt.json, ci-report.json and pr-report.md. |
| `deliver_receipt` | coordinator | Trace every receipt. Reuse a compatible delivery stage when available. |

Keep implementation, verification and review independent. Use a native
`human_approval` gate between review and PR. Label it in every language so
the human must open the reviewed preview and explicitly authorize the scoped
PR. Only approval can lead to PR work. Rework waits for a new subject and
cancellation ends the run. Use the review result as `previous` for both
the gate and PR work. No merge, release or production deployment.

Before each remote write, require the actual approval for this run and
round, then reopen the approved preview. Match previewId, buildSha256,
expiresAt, headSha and archiveSha256. Push without force, reconcile unknown
writes and require successful CI on that head. Reuse existing PR instructions
only if they enforce the preview checks. Never change sibling resources.
A screenshot or HTTP health check alone cannot pass. Stop on missing browser
access, unreachable or stale builds, failed checks, skipped interactions
or unclear evidence. A changed candidate or rebuilt preview requires fresh checks,
review and approval. Never share credentials or signed links in reports.

### Design review and freeze

When authoring a document-only design SOP, write these steps into the files
directly. Clarification is a runtime task for the coordinator. Use these
defaults unless the request specifies otherwise. Keep implementation,
repository changes, PRs and deployment out of the graph.

| Work node | Slot | Deliverables |
| --- | --- | --- |
| `clarify_requirements` | coordinator | requirements.md |
| `produce_design` | designer | proposal.md, interfaces.md, acceptance-plan.md, revision.json |
| `review_design` | reviewer | review.md, approval-request.json |
| `freeze_design` | coordinator | freeze-receipt.json |

1. Clarify the original request, constraints, non-goals and measurable success
   criteria. Record open questions. A missing decision that affects scope
   blocks acceptance until the requester clarifies it.
2. Have the designer deliver the proposal, interface contracts and acceptance
   plan. Link each requirement to an observable check. Record the exact
   revision and the Artifact references, SHA-256 and byte counts for review.
3. Have an independent reviewer check risks, feasibility, trade-offs and
   coverage without rewriting the proposal. Only a clean review may request
   approval of that exact document set.
4. Use a native human gate with the requested project roles. Rework waits for
   a new subject. Cancellation ends the round. Only approval leads to the
   final work stage. Both the gate and that stage consume the review result
   via `previous`. The gate's decision controls routing.
5. The coordinator verifies the actual approval receipt for this run, round
   and revision, then issues a freeze receipt referencing the unchanged
   documents. Missing approval or changed content blocks delivery. Require
   fresh review and approval for revisions. A later development request may
   reference the frozen version explicitly. Never start development here.

The coordinator may also handle clarification. Use separate designer and
reviewer slots. In each locale state the files to deliver, the conditions for
withholding summary acceptance and the limits of the authorization.

### Defect repair through PR

When requested, model these as distinct work steps. Adapt names and authorized
scope to the request. Give implementation, independent verification and review
separate Assistant slots and separate Coding Invocations. A typical six-slot
form has coordinator, diagnoser, implementer, verifier, reviewer and PR executor.

| Step | Required evidence and stopping rule in every translation |
| --- | --- |
| Reproduce | Freeze the unmodified baseSha, caseId, testSha256, fixture, command, environment and assertions. Record observed failure and raw log. Only a repeatable matching failure is `reproduced`. For any inconclusive or non-reproduced case, record `needs_information`, explicitly request missing details, stop and **withhold summary acceptance**. Never treat it as a pass or proceed to diagnosis. |
| Diagnose | Require that failure evidence. Establish cause, minimum scope and a nonempty list of related regression cases. Stop if unconfirmed. |
| Fix | Address only the cause. Preserve the original test and assertions. Deliver candidate source and tests, headSha, archiveSha256, a change report and actual test output. No push. |
| Verify | Independently replay the identical case on base and frozen candidate. Require `before=fail`, `after=pass` with the baseline failure matching the report and the test unchanged. Record `verification.json` and raw output. |
| Regression | Independently run all related cases on the same candidate. Record `regression.json` and raw output. Missing, skipped, failing, empty or unknown results block acceptance. |
| Review | Inspect the diff, `verification.json` and `regression.json` independently. Only a clean review may issue `approval-request.json` with repository, exact base/head, candidate digest, scope and nonempty requiredChecks. |
| PR and CI | Require a real matching human approval receipt. Only then allow the scoped non-forced push and PR creation/update. Record the real PR and require every required check to succeed on the same headSha. |
| Receipt | Trace accepted Artifacts, approval, PR and CI to the exact candidate. Block inconsistent evidence. Do not merge, release or redeploy. |

Between review and PR insert a `human_gate` using `platform.file-stage-approval@1`.
Bind the candidate role to the applicable human approver policy.
Preserve existing role restrictions. Only `approved` leads to PR, `rework` waits
for a new subject and `cancelled` stops. The gate consumes review's `result`
and emits a `decision` of type `platform.human-decision@1`. Bind the PR work
node's `previous` to **review's result**, never to the human decision. Keep the
approval request and receipt distinct. No instruction file belongs to the gate.

Use the exact filenames from each stage's `files` list. Record only the
non-secret environment details needed to replay the case. Redact credentials
in logs and artifacts.
In every language explain how to verify previous Artifact references, SHA-256
and byte counts, carry the same case and candidate identities forward, and
inspect both Project and Invocation deliveries before accepting the original
summary. A blocked stage preserves diagnostics and withholds acceptance. A
changed candidate needs fresh verification, review and approval. Keep these
conditions equally strict in all three languages.

Translate prose fully. Preserve identifiers such as `needs_information`.
Check each locale as you write. Use natural Traditional Chinese throughout
`zh_Hant`, including headings and body text. Check for stray Simplified
characters in individual words, even when the rest of the file looks right.

| English | 简体中文 | 繁體中文 |
| --- | --- | --- |
| Stop, request more information and withhold summary acceptance. | 停止，请求补充信息，不接受任务摘要。 | 停止，請求補充資訊，不接受任務摘要。 |
| Verify the exact commit. | 核对确切的提交。 | 核對確切的提交。 |
| Missing tests will block acceptance. | 缺少测试会阻止验收。 | 缺少測試會阻止驗收。 |

## Translation checklist for an existing SOP

Read the selected SOP declaration in full. Build a checklist from
`stages.*.instructions` or the matching `templates[].declaration.stages` in
the validation preview. For each work node, record the source path and missing
locale paths. Leave unreferenced Markdown untouched.

**读取阶段说明之前**，先核对该路径对应的工作节点。逐个读取清单中的原文，
不要按目录批量读取。流程图中的人工审批（`human_gate`）没有工作阶段说明。
例如，下表没有引用 `stages/approval.md`，因此跳过该文件的读取和翻译。

For example, a feature-to-PR SOP can have seven diagram stages and these six
instruction bindings. Derive the actual rows from the user's declaration.

| Work node | Source path | New paths for English and Traditional Chinese |
| --- | --- | --- |
| define_requirements | stages/requirements.md | stages/en_US/requirements.md, stages/zh_Hant/requirements.md |
| implement | stages/implementation.md | stages/en_US/implementation.md, stages/zh_Hant/implementation.md |
| verify | stages/verification.md | stages/en_US/verification.md, stages/zh_Hant/verification.md |
| review_code | stages/review.md | stages/en_US/review.md, stages/zh_Hant/review.md |
| create_pr | stages/pr_creation.md | stages/en_US/pr_creation.md, stages/zh_Hant/pr_creation.md |
| deliver_receipt | stages/delivery.md | stages/en_US/delivery.md, stages/zh_Hant/delivery.md |

These six source files need twelve new translations. Translate the approval
labels and outcomes in `pipeline.json`. Check the declaration for each package,
even when its directory contains more Markdown files.

## Find the actual source

- When the user names an existing Project directory, inspect that exact directory
  and its `plugin.json` first. Validate that directory, not another catalog item
  with a similar title. An existing complete copy does not need a published
  resource reference merely to edit or validate it.
- If a directory requested for inspection or repair is absent, report the
  observed path and current Project.
  Do not silently switch Projects, overwrite another copy or claim a copy exists.
- When copying an installed example, use `project_pipeline_catalog` to find
  the exact declared `templateRef`. Its immutable resource object is at
  `configuration.binding.parameters.pipelineTemplate`. Pass that object unchanged
  as `reference` to inspect the template and read each declared `path`.
  A title, package name, component key, contributionKey or templateRef string is
  not this object. Do not invent IDs, versions or content digests.
- A native code template without that file resource is not an editable package.
  Use the actual file-based example or explain the missing source.
- Copy all files needed by the complete target package, including instructions,
  form, Skills and resources. A selected component's file list may not include
  sibling components named by its manifest; use the platform's complete-package
  copy action if needed. Do not leave manifest references to uncopied files.
- Inspect and validate a copied baseline before business changes. Preserve source
  bytes and unrelated files. Users should describe their intended changes, not
  have to supply internal identifiers or DSL rules.

## Author from the live contracts

When a contract is unclear, use `project_pipeline_capabilities` with `schema: "template"`, `"pipeline"` or
`"form"` for the document being edited. Inspect the returned adapter descriptors
for operation inputs, outputs, cardinality, outcomes and registered refs.
An adapter `schemaRef` is an identity, not an inline JSON Schema. Do not guess its
shape or invent an operation because a similar name appears in another SOP.

A file package uses `plugin.json` with `extensions.xpertai.version: 4` and
`pipelineTemplates`. Keep these identities synchronized:

| Declaration | Required relationship |
| --- | --- |
| `plugin.json.name` | Own package name for a custom copy |
| SOP `key`, `version` | Component identity and immutable component version |
| Pipeline `template.key` | `agent-plugin:<package-name>:<component-key>` |
| Pipeline `template.version` | SOP component version |
| Pipeline `binding.templateRef`, form `templateRef` | `<template.key>@<component-version>` |
| SOP and pipeline `projectTypes` | Identical; use the current catalog's exact Project type |

Package version, component version and immutable resource `reference.version` are
different values. Preserve the resource object returned by the platform.
Never author reserved `binding.parameters.pipelineTemplate` or `agentProjectApp`;
the platform owns resource identity injection. New content in an already published
component, including changed instructions or resources, requires a new version.

Paths in the declaration are relative to the package root. The validation
`directory` is relative to the current Project workarea and contains `plugin.json`.
Do not double-prefix a package path or insert a host filesystem path.
For nested components a bare `pipeline.json` can select a sibling's graph. On
`PIPELINE_TEMPLATE_IDENTITY_MISMATCH`, check the file actually selected before
renaming anything. A shared path such as `stages/pr_creation.md` is intentional
only if both components use that exact file. Changing it affects both versions.
Validate the entire package and check the preview for every manifest entry.
Stage icons are optional. Use only values from the live pipeline schema.
If an icon fails validation, remove it or use a supported value. Do not infer values
from another icon library.

In YAML, quote strings containing `": "`; for example:

```yaml
title:
  en_US: "Feature: independent review"
```

## File-stage contracts

For the currently installed generic file-stage adapters:

- `platform.file-stage-start@1` consumes `requirement` from the subject.
- `platform.file-stage@1` consumes **both** `requirement` and `previous`.
  `requirement` expects one `platform.document-subject-schema@1`;
  `previous` expects one `platform.file-stage-evidence-schema@1`.
- The requirement stays bound to `{ "from": "subject" }`. A predecessor's result
  is accepted file evidence, not the original requirement. Bind it to `previous`,
  never to `requirement`.
- Use `platform.file-stage-completion@1`, the document subject resolver and an
  assistant executor. Confirm exact refs and slots against the live capabilities.
- SOP `stages` keys are **work node keys**, not lane keys, labels, human gates or
  terminal nodes. A graph may contain several work nodes in one lane.
- `stages.<nodeKey>.instructions` points to a real instruction file.
  `stages.<nodeKey>.files` lists delivery **filenames**, such as `review.md`,
  not instruction paths such as `stages/review.md`.
- A work stage advances on formal acceptance. When evidence is inconclusive,
  preserve the diagnostic and withhold acceptance. A report field such as
  `needs_information` cannot route the graph or authorize an action.

For an existing work node following a work node named `produce`, the input
fragment is:

```json
{
  "inputBindings": {
    "requirement": { "from": "subject" },
    "previous": { "from": "node_output", "nodeKey": "produce", "port": "result" }
  }
}
```

This is a fragment, not a complete graph. Use actual node keys and declared output
ports; do not copy `produce` into an unrelated graph. Other operation types may
have different input contracts. Read their descriptors instead of applying this
file-stage example universally.

Preserve the chosen SOP's independent verification, review, human approval and
failure/rework branches. Adding a review filename also requires corresponding
stage instructions. Do not delete gates, change required schemas, substitute
operations or add fake terminal success merely to make validation pass.

## Localize an existing SOP

Use the work-node checklist above. Read each declaration once.
Combine repairs and translations in a single
`sandbox_multi_edit_file` per existing file where possible. For a full
replacement use `sandbox_edit_file` with the original content. Reserve
`sandbox_write_file` for new files. Check tool results for errors. Keep
progress updates brief and leave time for final validation and a reply.

Use `en_US` (required), `zh_Hans` (Simplified Chinese) and `zh_Hant`
(Traditional Chinese) for the requested locales. Cover all of these fields:

- SOP title and description, pipeline title, lane, stage and node labels,
  and every gate `outcomeLabels` value. Keep machine keys, refs, ports,
  outcome codes, delivery filenames and approval rules unchanged.
- In `form.json`, extend each existing locale map, including the description,
  Assistant and Runtime slot labels and descriptions, parameter labels,
  descriptions and choice labels. Keep the package manifest `plugin.json`
  description a single string and preserve the manifest when translating a draft.
- In the SOP declaration, replace each work stage's scalar `instructions`
  path with a locale map. **Reuse the existing file at its original path**
  for its language. Create only the missing translations. For example, with
  Simplified Chinese source and three requested locales:

```yaml
instructions:
  en_US: stages/en_US/review.md
  zh_Hans: stages/review.md
  zh_Hant: stages/zh_Hant/review.md
```

Use the actual relative paths. Reuse shared paths and create each missing
translation once. Preserve the full procedure, evidence, filenames,
authorization conditions and the existing stage `files` lists.

Validate the final directory. Compare the new files against the instruction
paths in the checklist. Each new translation must be referenced by its intended
node. A valid legacy string still selects one file for every language.
Check that every requested locale is actually present in
the resulting form and instruction maps and that its path exists. Report
any missing translations explicitly.

## Repair with evidence

Read the entire `project_pipeline_validate` result. A response containing
`success: false` or `PIPELINE_AUTHORING_UNAVAILABLE` without file diagnostics
may indicate that parsing failed before component validation. Inspect the
actual root `plugin.json` against the example above, especially the exact
`$schema`, name, extension version and component paths. Correct observed errors
before retrying. An unavailable validator cannot establish success.

1. `valid: false` is blocking even if the tool returned normally with a digest
   and preview. Those fields do not mean the package passed.
2. Read each issue's `code`, `path`, `ref` and `message`. File diagnostics prefix
   the path with the package file; subsequent fields locate the declaration. Syntax/type
   diagnostics include line and column. Read that exact file and node.
3. Fix syntax and missing files first, then identity and structural errors, then
   adapter input/output mismatches. Revalidate the same directory after a coherent
   edit; syntax failures may have prevented later checks from running.
4. For `INPUT_SCHEMA_MISMATCH`, compare the expected schema/cardinality with the
   actual source. For `OPERATION_INPUT_MISSING`, restore the declared required
   input; deleting another failing input is not a repair.
   For `PIPELINE_STAGE_NOT_WORK`, map the stage to a real work node.
5. If the digest and diagnostics repeat, confirm that edits were saved to the
   validated directory and inspect the actual contract again. Do not keep
   renaming fields or cycling between speculative patches.
6. If a capability is unavailable, authority is denied, or the contract remains
   unclear, report the exact blocker and unfinished work. Do not bypass it by
   choosing another template or weakening validation.

Completion requires the final target directory to return `valid: true` with no
issues. A draft must pass before publication. `invalid_pipeline_template` and
`PIPELINE_TEMPLATE_IDENTITY_MISMATCH` are real errors even for unpublished
components. A digest or a preview of one valid sibling cannot clear them.
Compare the set of preview keys with `plugin.json`. For missing components
trace the package-relative paths, then validate again after repairs.
Report the package/component identity, directory, final digest and actual
validation result. Validation does not prove Runtime readiness or business success.

Publication, configuration and execution are separate authorized actions. For an
authorized publication, pin `expectedDigest` and keep the original request UUID
for receipt queries after an uncertain response. Configuration uses the exact
catalog contributionKey, templateRef, resource reference and declared form slots.
Only the successful configuration receipt's Project bindingId can start a
pipeline; a publication resource bindingId cannot. Never infer Git push, PR,
merge, npm release or deployment approval from permission to author an SOP.

For a combined repair and localization request, use the declaration to scope
file reads as well as writes. Before each `sandbox_read_file` for a stage
document, match its exact path to a work node's `instructions`. Skip a path
that appears only in the package file list unless the user requested that
document separately.
