# Xpert Platform declaration authoring changes and implementation order

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

[中文](2026-12-09-platform-pipeline-authoring.md) · [Overall proposal](2026-12-09-declarative-sop-authoring-en.md) · [Platform review inventory](platform-change-review.md)

P9-DECLARATIVE 0.1 steps 1–7 and LoopFactory coordinating Assistant integration were approved on December 9, 2026 and are implemented. Xpert Platform provides discovery, validation, workarea publication, project configuration and execution tools. LoopFactory equips its coordinating Assistant with them and maintains Coding templates, planning guidance and domain adapters.

Implement shared contracts, parsing/catalog, capability discovery/validation, workarea publication, versioned binding/execution, Assistant tools, then management UI. The first six steps deliver a usable end-to-end path. Each step includes its own acceptance checks. Implementation is in the Xpert `codex/pipeline-authoring` worktree on `3d15ec60e8be`, which includes P8. Feature documentation lives in Xpert at `docs/en/guides/project-pipelines/declarative-authoring.mdx` and its Chinese counterpart. The [acceptance record](../acceptance/p9-declarative-20261209-en.md) separates automated checks, live Assistant integration and remaining work. Step 7 and the coordinating Assistant integration have a separate [acceptance record](../acceptance/p9-step7-20261209-en.md).

## 1 Existing foundations and additions

| Existing foundation | Addition |
| --- | --- |
| Native DAG, fork/join/router/external_wait, Definition/Binding and Invocation | File-template loading, resource references and tool access using the existing scheduler |
| Agent Plugin ZIP/Git import, digests, version references, installation and cleanup | Workarea source, reliable snapshot publication, request receipts and Pipeline template components |
| Operation descriptors with ports, effects, idempotency and retries | Author-facing discovery from scoped registrations, plus missing declaration parameter descriptions |
| Catalog.configure, Commands.configure and project_start_pipeline | New template source, configuration tool and existing P8 conversation/result integration |
| Workarea and Volume access | Trusted directory resolution and capture of complete immutable publication content |

The platform manages templates and versions. Coding candidates, code review, Git/PR, CI and business acceptance remain LoopFactory responsibilities.

## 2 Ordered changes

### Step 1 Shared declaration contracts

**Locations:** `packages/contracts/src/agent-plugin.ts`, `packages/contracts/src/ai/project-pipeline/`, and a new independent Pipeline template resource schema.

- Add `extensions.xpertai.pipelineTemplates` under extension schema version 4, plus a `pipeline_template` component kind.
- Describe key/version, title, project applicability, Pipeline/form paths, stage resources and capability dependencies. Retain the native graph DSL.
- Define exact installed resource references, package digest and component key, publication requests, component diagnostics, receipts, conflicts and dependency failures.
- Define template namespaces and source ownership. Immutable template content includes DSL and referenced instructions, Skills and role templates. Track package and template content digests separately; graph identity alone is insufficient.
- Initially retain existing publication scope and authorization. Distinguish publication visibility from the project receiving a binding.

**Acceptance:** JSON/YAML parsing and field-path errors for missing references, duplicate keys and invalid fields; schema 1/2/3 packages retain existing behavior.

### Step 2 Package parsing and template catalog

**Locations:** `agent-plugin/packages/agent-plugin-parser.ts`, manifest schema, `agent-plugin/catalog/`, internal queries, new `agent-plugin/pipeline-templates/`, and `pipeline/configuration/pipeline-catalog.service.ts`.

- Parse the new component, Pipeline/form, instructions and dependencies with component diagnostics; expose it through an internal platform query.
- Allow templates to target existing project types, with several SOPs available for one project.
- Aggregate Native contributions, existing Project Apps and file templates in one catalog with source, version, applicability, dependencies and disabled state. Support exact historical lookup.
- Built-in and custom templates share the catalog contract. Data packages reference installed handlers and cannot register or shadow executable server adapters.
- New templates use platform execution authority and host-supplied installation identity. Import/publication never starts work; triggers retain their separate authorization checks.
- Preserve the old Project App sequential file-stage protocol. Validate new components against native graph rules and actual adapter contracts.

**Acceptance:** Two file SOPs appear for an existing project without enum changes; Release Video and Native contributions remain discoverable.

### Step 3 Capability discovery and validation

**Locations:** `pipeline/configuration/`, `contracts/src/ai/project-pipeline/catalog.schema.ts` and existing validators; reuse contribution and runtime adapter registries.

- Expose scoped node kinds, stable adapter refs, input/output schemaRefs, effects, idempotency/retry semantics, role/runtime choices and actual installation availability.
- Existing schema descriptors primarily contain refs, which are not full JSON Schemas. Add serializable schemas/descriptions only where authoring requires them; retain runtime parsers as final validators.
- Validate paths, resources, graph/dataflow, ports, roles, dependencies and forms. Return code/path/ref diagnostics the Assistant can act on.
- Distinguish declaration validity, dependency availability and execution readiness. Static validation performs no effectful operations. Configuration/start revalidate current access and actual executors.
- Optional validation and publication share a validation service; publication checks its own captured snapshot.

**Acceptance:** Distinct diagnostics for unknown adapters, port mismatches, unavailable runtimes and invalid graphs; compatible parallel graphs pass without starting work.

### Step 4 Workarea publication and durable receipts

**Locations:** `shared/volume/work-area.ts` and file authorization entry points, new `agent-plugin/publication/`, existing import/storage/activation services and `agent-plugin/persistence/`.

- Accept a relative directory, requestId and optional expectedDigest. Resolve user, organization, project, Assistant and Volume from trusted context.
- Capture a complete package through authorized file access, producing a fixed temporary snapshot and manifest. Check containment, symlinks, limits and all references; recheck for concurrent changes and return conflicts. Validate, hash and import the same snapshot. Individual file reads are not an atomic Volume snapshot.
- Add a `workarea` source with bounded provenance and digest. Use platform storage configuration and omit absolute server paths from receipts.
- Add durable per-scope/requestId publication receipts. The `agent_plugin_publication` table records initiator, request/content digests, phase, package/template refs, result and errors, with a unique scoped request key. Reuse package and resource-binding tables.
- Identical requests return their receipt; changed content under the same request conflicts. Record package import and publication results in one database commit where possible; reuse file cleanup and preserve recovery checkpoints across filesystem/database boundaries.
- Check immutable template versions under the existing package-scope lock before the first project binding. Invalid requested components cannot produce a published result.
- Check file access, publication authority and target scope separately, retaining `requireResourceAdmin`. Publication availability and project readiness are distinct outcomes.

**Acceptance:** Publish both existing-format and new-template packages from workarea; cover edits during capture, version conflicts, concurrent retries, restart, lost acknowledgements and partial failure. Queries establish what actually committed.

### Step 5 Versioned resources and project binding

**Locations:** `agent-plugin/pipeline-templates/`, installations/maintenance, catalog and managed-start services, plus resource reading/verification in `project-runtime.service.ts`, `project-runtime.schema.ts`, `project-stage.adapters.ts` and `project-evidence.service.ts`.

- Configure from the exact published template reference through existing Definition/Binding commands. Never resolve an old binding to the latest package.
- The host supplies managed references and checks project applicability, actual Assistants/runtimes, roles and budgets. Model input cannot redirect references to unauthorized packages or projects.
- Resolve instructions/resources by pinned version and node key, checking integrity, scope and actual operation identity. Relevant adapters retain file completion, business acceptance and human approval semantics.
- For templates reusing file stages, introduce an explicit resource-source type distinguishing Project Apps and Pipeline templates. Retain application/project-type checks for old sources; check template applicability and declared nodes for new sources. Stage preparation and evidence reads use the same fixed reference.
- Provide generic resource resolution internally. Deliver resources to LoopFactory adapters through existing task inputs or bounded file references first; extend public execution context only if a concrete integration demonstrates a gap.
- Reuse retainReference and cover new template references in historical lookup, disabling and cleanup. Publishing a new version neither deletes nor replaces resources used by old runs.
- Reuse P8 conversation-origin start and result delivery. Reconcile its branch baseline before implementation.

**Acceptance:** Run v1, publish v2, and verify the existing run reads v1 while a new binding explicitly chooses v2. Retries recover original bindings; revocation/disablement returns specific causes; old Project Apps retain their contracts.

**Capability boundary:** Native parallel graphs do not make current file stages accept arbitrary inputs. Their fixed previous input and formal task acceptance remain applicable. LoopFactory supplies Coding candidate/review semantics and reusable Coding adapters. Platform acceptance uses valid installed adapters.

### Step 6 Configurable Assistant tooling

**Locations:** A generic `pipeline-authoring` middleware under `xpert-project/plugins/`, using existing middleware configuration; reuse project-tasks start and P8 result tools.

| Implemented tool | Responsibility |
| --- | --- |
| `project_pipeline_catalog` | Templates and exact versions, with authorized declaration reading/export for copying into workarea |
| `project_pipeline_capabilities` | Actual composable capabilities and constraints |
| `project_pipeline_validate` | Optional draft validation |
| `project_pipeline_publish` | Generic platform package publication with immutable receipts |
| `project_pipeline_publication` | Publication status/recovery lookup by requestId |
| `project_pipeline_configure` | Pinned template configuration through existing binding commands |
| Existing `project_start_pipeline` and result tools | Start/read results with original-conversation delivery |

Assistant templates can configure the middleware; LoopFactory declares its dependency. Existing file tools edit workarea content. Platform-internal calls use ordinary DI or typed domain CQRS. Exposing tools does not itself require a new SDK Capability.

Service execution rechecks permissions. Tool selection grants no extra publication or management authority. Recoverable failures return structured outcomes, commit status and recovery references so the Assistant chooses its next action. Middleware does not hardcode planning sequences.

**Acceptance:** A natural-language request produces files and a real publication, binding and run receipt. Another domain Assistant uses the same middleware without Coding branches in platform code.

### Step 7 Unified management UI

**Locations:** `apps/cloud/src/app/features/setting/plugins/agent-plugins/`, existing Project Pipeline configuration UI and client services.

- Display built-in/custom source, versions, dependencies, status and project usage from the shared catalog.
- Support copy to workarea, file inspection, version diffs, publication results, explicit version binding and disabling through the same services and permissions.
- Rollback means selecting an older version for a new project configuration. Existing runs remain pinned, and built-in updates remain source-owned.
- Add bilingual documentation distinguishing publication state and execution readiness.

**Acceptance:** UI and tools show the same versions, status and authorization; disabling or choosing a new version never rewrites historical bindings.

## 3 Dependencies and milestones

| Order | Dependency | Usable result |
| --- | --- | --- |
| 1 → 2 | Contracts before parsing/catalog | Platform recognizes file SOPs |
| 3 | 1/2; existing-registry discovery can start earlier | Authors can discover legal compositions |
| 4 | 2/3; file capture can start earlier | Recoverable, queryable workarea publication |
| 5 | 2/4; resource/configuration implementation can proceed in parallel | Published resources bind and execute through native Pipeline |
| 6 | Tool scaffolding can start after 1; end-to-end acceptance needs 3/4/5 | LoopFactory equips its Assistant to complete the workflow |
| 7 | Stable catalog and write services | Full human management experience |

The first publication check can use the existing Release Video format. Full extension acceptance requires a new template applicable to an existing project and native parallel nodes, proving both compatibility and the new resource capability.

## 4 Initial scope and follow-up items

Steps 1–6 implement: the new component, catalog/validation, workarea publication and receipts, retained versions, project bindings and middleware. Step 7 adds Cloud management, complete-package copying, file diffs and historical version configuration. The existing Desktop catalog gains translated labels for the new component kind. Reuse Pipeline/Invocation, resource storage and authorization. New durable data primarily consists of publication receipts; template content stays in package descriptors/files and Definition/Binding use existing tables.

Ordinary-member publication, project-only package visibility and unattended Assistant delegation are separate follow-up authorization features. Existing imports require administrators; project configuration requires management rights and rejects the assistant project role. Interactive tools use an actually authorized user context. Enabling middleware does not relax those checks.

Before enabling publication, verify older packages, Native contributions, existing bindings and P8 delivery. Tools can be disabled independently. Once runs reference new resources, retain their readers/resolvers; a server unaware of the new component is not a safe blanket rollback.

The user approved steps 1–6 and subsequently step 7 with coordinating Assistant integration and test acceptance. Implementation boundaries, deployment facts and results are recorded separately for [steps 1–6](../acceptance/p9-declarative-20261209-en.md) and [step 7](../acceptance/p9-step7-20261209-en.md).

## 5 Source evidence

Reviewed local Xpert `de2c261b8` on December 9, with P8 worktree conversation-start wiring as an integration dependency. This is the historical proposal baseline. Implementation uses `3d15ec60e8be`; the new directories, tools and receipt table now exist.

- [Agent Plugin contracts](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/contracts/src/agent-plugin.ts), [Pipeline descriptors](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/contracts/src/ai/project-pipeline/catalog.schema.ts).
- [Package parser](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin-parser.ts), [Project App parser](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-app-parser.ts): current assembly and sequential constraints.
- [Catalog/configuration](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/pipeline/configuration/pipeline-catalog.service.ts): aggregation, authority, configuration and retention.
- [Workarea mapping](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/shared/volume/work-area.ts), [package import](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin.service.ts): trusted paths and publication authority.
- [Persistence](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/persistence/agent-plugin.entity.ts), [update receipts](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/maintenance/agent-plugin-update.store.ts): sources currently support git/zip; a scope's latest update progress is not a multi-request publication ledger.
- [Stage runtime](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-runtime.service.ts), [retention](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/commands/handlers/retain-project-app.handler.ts), [cleanup protection](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/maintenance/package-references.ts).
- [Start tool](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/plugins/project-tasks/tools/pipeline.ts), [middleware pattern](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/plugins/project-tasks/project-tasks.middleware.ts).

Optional domain conversion: extract an existing SOP only when the Assistant needs to edit it. This requires validating subject creation, fixed-template entry points, independent roles, Runtime and file handoffs. Platform management and Assistant tooling do not perform these domain changes automatically. Ordinary-member publication, project-private packages and unattended delegation remain planned.

[Real Coding acceptance](../acceptance/p9-coding-sop-20261209-en.md) on December 9 passed implementation/package checks but exposed file-delivery and stage-collection gaps. Fix the current Runtime integration first; existing SOP migration is not a prerequisite.
