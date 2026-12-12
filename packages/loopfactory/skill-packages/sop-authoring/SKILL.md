---
name: sop-authoring
description: Inspect, validate, diagnose, create, customize and repair declarative SOP packages with Xpert SOP Tools. Use for read-only SOP checks and error explanations as well as edits to plugin.json, declarations, pipeline graphs, forms and stage instructions.
---

# SOP authoring

Use the current Project's authorized file and SOP tools. This guide applies to
ordinary declarative Agent Plugin packages, including the built-in feature-pr
example. It does not grant publication, execution or remote-delivery permission.
Read-only inspection and error explanation are also SOP authoring-domain tasks.
Apply this guide, but do not edit files when the user has only asked for diagnosis.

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

Use `project_pipeline_capabilities` with `schema: "template"`, `"pipeline"` or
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

User-visible declaration text may be a legacy string or a locale map with required
`en_US` and optional `zh_Hans`/`zh_Hant`. Use locale maps for pipeline titles,
lane/stage/node labels, outcome labels and stage `instructions`; each instruction
path must point to a real package-relative Markdown file. Keep keys, refs, node
kinds, ports and outcome codes language-neutral.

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
