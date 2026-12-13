---
name: sop-authoring
description: Inspect, validate, diagnose, author, localize and repair Xpert SOP packages. Use for read-only checks and edits. For stage translations, open only files bound by stages.*.instructions. 工作阶段说明只读取 SOP 声明引用的原文。未引用的 stages/approval.md 不要打开或翻译，人工审批标签在 pipeline.json 中处理。
---

# SOP authoring

Use the current Project's authorized file and SOP tools. This guide applies to
ordinary declarative Agent Plugin packages, including the built-in feature-pr
example. It does not grant publication, execution or remote-delivery permission.
Read-only inspection and error explanation are also SOP authoring-domain tasks.
Apply this guide, but do not edit files when the user has only asked for diagnosis.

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
- If the directory is absent, report the observed path and current Project.
  Do not silently switch Projects, overwrite another copy or claim a copy exists.
- When starting from an installed example, use `project_pipeline_catalog` to find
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

Read the entire `project_pipeline_validate` result:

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
issues. Report the package/component identity, directory, final digest and actual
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
