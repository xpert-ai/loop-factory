# Declarative SOPs and Assistant planning proposal

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

[中文](2026-12-09-declarative-sop-authoring.md) · [Documentation](../README.md)

Xpert Platform provides generic declaration resources, a unified catalog, and tools for discovering, validating, publishing and configuring Pipelines. LoopFactory equips its coordinating Assistant with those platform tools, Coding SOP planning guidance, presets and reusable Coding execution capabilities. Ship backend delivery, frontend delivery, bug fixing and product design as presets in that catalog. Users and the Assistant use the same format to create workflows, adjust roles and stages, and configure them in Xpert Project Pipeline.

This follows the requested direction of flexible extension and centrally managed built-ins. Establish declarative composition before implementing more scenario presets. Tools, resource fields and adapters introduced below are proposed additions.

## 1 Existing support and limits

Release Video 2.4.0 is an Agent Plugin file package with `extensions.xpertai.version: 3`. Its manifest references an Assistant template and a Project app. `project.json` links the Pipeline, form, document suggestions, Skill and stage instructions. `pipeline.json` uses the existing Pipeline DSL. The package needs no video-specific Nest service or entity. Its workflow prepares a proposal, waits for owner approval and produces the video. Host file-stage adapters collect formally accepted Project Task artifacts, with independent execution review when requested. [Package guide](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/agent-plugins/release-video/README.md) · [Pipeline](https://github.com/xpert-ai/xpert-plugins/blob/79ce69fd12805ff4b4fc876e6c39a05d06f7a71a/agent-plugins/release-video/xpertai/pipeline.json) · [Stage adapters](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-stage.adapters.ts)

| Source finding | Consequence |
| --- | --- |
| Project App import accepts work, human-gate and terminal nodes with fixed file-stage adapters. Work stages are sequential. Non-approved branches end the run | Expand the portable declaration loader for parallel review, general routing and external CI waits |
| Native Pipeline already supports fork, join, router and external-wait nodes | Reuse its DAG, dataflow validation and scheduler |
| Project App import and runtime require the app's own project type | Add a Pipeline template resource applicable to an existing project type, allowing several SOPs in one LoopFactory project |
| Commands.configure accepts a full configuration, validates it and persists Definition/Binding. Catalog.configure selects a registered template and allowed fields | Reuse these commands to save valid configurations. Complete file resources additionally need installation, version retention and stage resolution |
| Definition content is immutable within a key/version, and binding requests are idempotent | Return these existing durable identities from authoring tools |
| LoopFactory's SOP list, tool enum and parts of preflight are hardcoded | Discover templates and setup requirements from common catalog metadata |

Sources include the [Project App parser](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-app-parser.ts), [flow restrictions](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/projects/project-pipeline.validation.ts), [native node schema](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/contracts/src/ai/project-pipeline/node.schema.ts), [app identity validation](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin-parser.ts), [configuration persistence](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/xpert-project/pipeline/runtime/pipeline-managed-start.service.ts) and [LoopFactory catalog](../../packages/loopfactory/src/catalog.ts).

## 2 Product structure

The LoopFactory coordinating Assistant is the entry point for Coding SOPs. It receives requests such as “create a backend delivery workflow with parallel security and correctness reviews, followed by approval and a PR.” Through its configured platform tools, it discovers available templates and capabilities, chooses reuse or authoring, and presents the stages, roles, outputs and unresolved business decisions. With sufficient authorization it can validate, publish within the allowed scope, configure and start the workflow.

The platform manages declaration resources through one catalog showing built-in, team and project sources. It supports viewing, copying, editing drafts, validation, version diffs, publication, binding and disabling. Each entry has a stable identity, version, source, project applicability, dependencies and availability. LoopFactory's Coding entry displays applicable resources and their status from that same platform catalog.

| Owner | Responsibilities |
| --- | --- |
| Xpert Platform | Generic declaration contracts and catalog, workarea file access and publication snapshots, validation/publication/configuration tools, version storage, authorization, Pipeline and Invocation execution |
| LoopFactory | Coordinating Assistant template and platform tool configuration, Coding planning Skills/prompts, Coding presets, domain adapters and acceptance rules |
| Coordinating Assistant | Choose templates from the task and available capabilities, edit workarea files, call platform tools to publish/bind/start, and revise its plan from receipts |

Platform tools remain domain-neutral. Assistants for other domains, such as Release Video, can use the same capabilities. LoopFactory guidance and adapters handle Coding requirements, candidates, code review, PRs and CI semantics.

| Resource | Contents | Ownership |
| --- | --- | --- |
| SOP template | Graph, role slots, stage instructions, delivery requirements, default limits and configurable fields | Shared versioned format for built-in and custom resources |
| Project binding | Selected template version, real Assistants/runtimes, human roles, parameters and budgets | Existing Xpert Pipeline Binding |
| Run | Requirements, binding snapshot, rounds, nodes, execution and artifacts | Project Pipeline and Agent Invocation |
| Execution capability | File tasks, review, fixed candidates, PRs, CI and release operations | Core modules or independent adapters, with discoverable contracts |

One entry Assistant can serve several workflows. Independent review nodes retain their own configured roles. Stage assistants carry out assigned work while the platform advances the workflow.

## 3 Declaration resources

The Assistant authors SOP files directly in its current workarea. An Xpert Platform publication tool captures an authorized directory and reuses the platform's Agent Plugin import, validation and versioned storage. ZIP/Git import remains another source for the same resource format. The platform adds a Pipeline template component that can target existing projects. A proposed field is `extensions.xpertai.pipelineTemplates`, introduced under a new schema version. The current importer does not support that field yet.

```text
loopfactory-sops/
  plugin.json
  sops/
    backend-delivery/
      sop.json
      pipeline.json
      form.json
      stages/plan.md
      stages/implement.md
      stages/review.md
      stages/deliver.md
    frontend-delivery/...
    bugfix/...
    product-design/...
  templates/
  skills/
```

`pipeline.json` retains the native `ProjectPipelineConfiguration` DSL. `sop.json` adds catalog metadata, dependencies, stage instruction resources and completion contracts, referencing the Pipeline and form. Native Pipeline contains the actual sequencing, parallelism, routing and waiting.

The minimum resource descriptor includes a stable key/version, bilingual title/description, applicable project types, Pipeline/form paths and a node-keyed stage resource map. That map declares instruction files, outputs, completion requirements and registered capability dependencies. Add new fields to shared Contracts first. The host assigns package provenance, installation identity and content digest.

Published bindings pin resource version and digest. Changes to instructions, prompts or tool configuration produce a new resource version. Business requirements can be edited or revised under the selected SOP's rules. Formal review, PR and release operations refer to their exact candidate revisions.

Scripts, testing methods and task detail can live in Skills and stage instructions for authorized sandbox execution. A new authentication mechanism, external effect or completion semantic requires a reusable adapter. Subsequent workflows compose that adapter through declarations.

Built-ins share one LoopFactory publication source and the same schema/validator as custom resources. They enter the platform's unified resource catalog and version management. The core remains one Native plugin, with SOP files distributed as declaration resources. Teams copy presets into their own keys and version lines. Projects select upgrades, and historical runs retain their original versions. Existing local review, package delivery and Software Delivery enter the same catalog while their reusable capabilities are extracted incrementally.

## 4 Platform tools and Assistant configuration

Xpert Platform provides these generic tools, which LoopFactory enables in its coordinating Assistant configuration. Names are proposed and interfaces will enter platform contracts during implementation. Reuse existing tool names and implementations wherever they already fulfill the responsibility.

| Tool | Input and result | Effect |
| --- | --- | --- |
| `project_pipeline_catalog` | Current project and filters, returning installed versions, applicability, dependencies and available actions | Read |
| `project_pipeline_capabilities` | Trusted project scope, returning node kinds, adapter refs, input/output schemas, effects, retries, role/runtime choices and resource refs | Read, excluding secrets and unauthorized resources |
| Existing workarea file tools | Create, read and edit DSL, stage instructions and Skills, optionally copied from a preset | Ordinary files in the authorized workarea |
| Optional `project_pipeline_validate` | A workarea-relative directory, returning digest, field-path errors, missing dependencies, checks and preview | Authoring feedback |
| `project_pipeline_publish` | Workarea-relative directory, requestId and optional expectedDigest. Captures and validates a snapshot, returning immutable resource refs, digest and status | Authorized publication scope using resource import/storage |
| `project_pipeline_configure` | Published ref, Assistant/runtime choices, parameters, budget and requestId, returning bindingId, revision and definitionDigest | Existing host configuration commands |
| Existing `project_start_pipeline` and result tools | Binding, business context and requestId, returning actual run receipts | Governed execution |

Discovery includes host and dependency versions. The model selects real returned references. Unknown refs yield validation errors. Catalog.configure handles installed templates, while the full configuration command persists validated definitions. Tools do not write Pipeline tables directly.

The LoopFactory coordinating Assistant configuration contains:

- **Tools:** Platform workarea file tools, template/capability discovery, optional validation, publication, project configuration, start and result queries.
- **Coding guidance:** Skills/prompts describing how to compose development, verification, independent review, human approval and delivery stages, including required files and evidence.
- **Template and capability references:** Built-in Coding template sources and project applicability. Discover actual installed adapters, Assistants, runtimes and custom SOPs through the platform catalog.
- **Invocation scope:** Trusted user, project and workarea context supplied by the platform. Enabling a tool grants no additional publication or project-management authority.

This configuration lets the Assistant plan Coding SOPs autonomously, choosing calls from the task and tool results. The platform executes tools and stores receipts; LoopFactory maintains domain content and capability contributions.

A typical interaction discovers capabilities, drafts, fixes validation errors, publishes, binds and starts within authorization. The Assistant chooses its calls based on results. Mutating tools revalidate content and current access at commit time. A request to design yields a draft. A request to configure and run can proceed end to end when allowed. Human approval nodes retain their assigned decision makers. An autonomous identity with project role `assistant` currently cannot save configurations, so unattended configuration would require a concrete scoped delegation design.

## 5 Persistence and recovery

Keep editable drafts as ordinary workarea files and published snapshots in managed Agent Plugin storage. Use existing Pipeline tables for definitions, bindings and runs. Retain referenced historical versions. Disabling a template stops new selection while preserving historical inspection. Revoked execution dependencies produce an explicit blocker handled through existing task controls.

The write sequence has separately observable commit points.

1. Capture the authorized workarea file set in a temporary server snapshot. Validate syntax, paths, dataflow and capabilities against that snapshot and compute its digest.
2. Import and publish that resource within the authorized scope, returning a versioned reference.
3. Resolve the fixed reference, recheck roles/runtime/budget and save the binding through the host.
4. Start with the fixed binding and business context through the original conversation path, retaining P8 origin and result delivery.

Each step reuses or adds requestId-based idempotency and receipt queries. Repeating identical content returns the original result. Reusing an ID with changed content conflicts. If publication succeeds and binding fails, recover the published reference and continue binding. If a start acknowledgement is lost, inspect the original request's run. Recoverable receipts cover partial success across resource publication and project configuration.

### Publication from workarea

Use one dedicated directory per package, such as `sops/backend-delivery/`, containing `plugin.json` and the referenced Pipeline, form, templates, Skills and instructions. Resolve directory paths relative to the current workarea through trusted execution scope and Volume access. A sandbox `/workspace/...` path cannot be read directly as an API-server filesystem path.

One publication call can read, snapshot, validate, store and activate the resource. A separate validation call is optional. Publication always performs its own validation. The proposed input is below.

```json
{
  "directory": "sops/backend-delivery",
  "requestId": "00000000-0000-4000-8000-000000000001"
}
```

A successful response includes stable package/template refs, version, digest, publication scope and explicit published status. Multi-component packages return component results and diagnostics. Project binding and starting use explicit subsequent tools, which the Assistant may call consecutively within an authorized task.

Implementation must address these concrete issues.

- **Concurrent editing.** Validate, hash and import the same captured snapshot. Detect changing content or file sets during capture and report a conflict. If expectedDigest is supplied, compare it with the snapshot. Individual file reads provide no directory-wide transaction. Consistent collection needs implementation and verification.
- **Package boundary.** Publish a dedicated directory and verify all references, containment, file count and size. Missing referenced files and escaping symlinks block the requested SOP. Use system connection references for credentials and avoid including unrelated workarea files.
- **Component validity.** The existing parser can record component diagnostics and continue import. The new tool must verify the requested SOP, templates, Skills and dependencies and report failures or partial commits. Resource publication and project execution readiness receive distinct results.
- **Versions and retries.** Further edits remain drafts and publication produces an explicit new version. Different content under the same template version conflicts. Repeating the same request and snapshot returns its receipt. A changed snapshot under the same request conflicts. Unknown outcomes require a publication-record query before retrying.
- **Access and visibility.** Check file access and publication authority separately. Existing imports require resource administration and Agent Plugin bindings use scope visibility. Project-only visibility needs explicit resource-contract support. Directory location grants neither authority nor visibility.
- **DSL support.** Workarea publication uses the same parser. Existing Release Video sequencing, project-type checks and formal acceptance conditions remain enforced by its protocol. Section 7 describes the broader template component extension.

Users can copy a preset into workarea, edit it and publish a custom identity/version with a source reference. Rollback selects an older published version.

Relevant implementations are [workarea mapping](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/shared/volume/work-area.ts), [Workspace files](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/plugin-sdk/src/lib/runtime/capabilities/workspace-files.ts), [package import](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin.service.ts) and [stored-package integrity](https://github.com/xpert-ai/xpert/blob/3d15ec60e8beeec11157e91c2af902c2ce5ee34b/packages/server-ai/src/agent-plugin/packages/agent-plugin-storage-error.ts). The platform publication tool reuses these services through internal dependency injection under a trusted invocation scope. LoopFactory configures that tool on its Assistant and retains the existing public extension boundary. Internal platform reuse does not itself require a new public SDK publication API.

## 6 Completion and routing semantics

| Existing capability | Completion contract |
| --- | --- |
| `platform.file-stage-*` | Formal task acceptance, exact artifact versions, required files and optional independent execution review |
| LoopFactory file delivery | Fixed requirement/candidate, file digests, independent verification and Code Review reports, with `agent-report-only` delivery |

Preserve both explicit contracts. First prove that LoopFactory file stages can be driven by arbitrary valid node keys, role slots and file contracts. Current Case identity, binding checks, candidate types and role lists still assume package-local. Extract reusable behavior before claiming general SOP support.

Result branches reference registered result schemas and routing policies. A verifier may select pass, rework or needs_input based on executed checks. Routing uses that sealed result. Candidate identity, current authorization and remote commit checks remain the responsibility of the relevant PR/release adapter. Parallel nodes consume the valid shared candidate and joins validate their required outputs. Requirement revisions follow existing round semantics.

Data packages reference installed handlers. New operation semantics require an adapter implementation once, and subsequent SOPs can use it through files.

## 7 Concrete platform additions

See [Platform changes and implementation order](2026-12-09-platform-pipeline-authoring-en.md) for affected modules, persistence changes, acceptance and dependencies.

Existing platform services and SDK APIs already support querying, checking, configuring and executing Pipelines. Generic tools live in Xpert Platform and reuse these services. LoopFactory is a domain consumer that configures and uses the tools. The investigation identified these additional requirements.

| Addition | Concrete gap and proposed scope |
| --- | --- |
| Declarative Pipeline template resource | Current Project Apps couple templates to a new app/project type and sequential file stages. Add a component for existing projects, reusing package storage, scope, retention and catalog aggregation while preserving the older protocol |
| Capability discovery for authors | Platform discovery tools expose authorized adapter contracts and actual availability, preferably by extending the existing catalog. LoopFactory and other domain Assistants use the same contract |
| Scoped package validation/publication | Human ZIP/Git import and binding APIs exist. Add the platform tool path from trusted workarea capture to publication, reusing internal import/version services and adding consistent snapshots, full component validation, digests, idempotent receipts and queries. LoopFactory configures the tools and authoring guidance |
| Assistant tool integration | Existing configuration commands save Definition/Binding. The platform exposes publication, project binding and execution through tools with trusted context and commit-time authorization. LoopFactory declares the required tools in its coordinating Assistant configuration |
| Versioned stage resources | Fixed file stages resolve `agentProjectApp` and require its project type. Add explicit resource resolution for the new component, checking version, node declaration and access. Coding-specific decisions remain in LoopFactory adapters |

Interactive tools can call configuration APIs under a properly authorized user context. Verify the host's actual scope. Propose additional delegation only when a concrete consumer cannot use the existing path.

These changes require the separate platform review specified by the repository's AGENTS instructions. The proposal identifies consumers and effects for that review. LoopFactory Assistant configuration, Coding guidance, template resources and existing-capability compositions can be prepared independently. Platform implementation uses a separate worktree. Evaluate a new public SDK API only if a concrete external consumer later needs access that platform tools cannot provide.

## 8 Presets and delivery stages

| Preset | Specific work | Composable delivery |
| --- | --- | --- |
| Backend delivery | Requirements/interfaces, implementation, independent tests/review | Source/package, PR or authorized release target |
| Frontend delivery | UI/interaction, preview, visual/accessibility checks, human preview | Preview, source/package, PR |
| Bug fixing | Reproduction, cause, before/after regression and review | Patch/package, PR |
| Product design | Requirements, design, independent review and human freeze | Documents or input for development |

PR creation, CI waiting and delivery summaries are reusable stages. `feature-pr` can remain a named development-to-PR preset using those capabilities. Existing review and local package scenarios share the catalog. Release can also be a separately composed SOP where its goal and authorization warrant one. Claude and execution environments are runtime selections.

## 9 Implementation and acceptance

| Batch | Ownership and deliverable | Acceptance |
| --- | --- | --- |
| A | Platform: declaration format, resource catalog and dynamic discovery. LoopFactory: built-in Coding template resources | Load an existing flow from files with the same digest or an explicit new version. Add a template without changing tool enums. Bindings and history remain host-managed |
| B | Platform: discovery, workarea access and optional validation tools. LoopFactory: Assistant tool configuration and Coding planning Skills/prompts | Natural language produces a previously unknown native configuration and instruction files. The Assistant repairs structural errors and saves a previewable draft |
| C | Platform: workarea snapshot publication and project configuration tools with versioned references. LoopFactory: coordinating Assistant integration | An Assistant-authored template appears in the platform catalog and binds to a project. Versions match, retries reuse bindings and unauthorized references fail |
| D | LoopFactory: reusable Coding file stages and a real custom workflow. Platform: versioned resource resolution and native execution | Add only declarations/instructions to run implementation → parallel verification/review → human approval → local delivery. Custom node names and role slots work, restart observes original executions and old versions remain traceable |
| E | LoopFactory: four scenario presets and PR/CI capabilities using the platform catalog | Presets compose installed adapters. Verify real Git/CI, same-PR rework, stale-candidate rejection and lost-acknowledgement recovery |

LoopFactory configuration and guidance in B can be prepared alongside platform review; tool integration depends on platform implementation. C and D jointly establish end-to-end declarative authoring. CI repair proceeds independently.

Architecture acceptance also validates, publishes and binds a template from another domain with the same platform tools. With LoopFactory disabled, generic platform tools remain available and Coding templates report any unavailable dependencies. This demonstrates domain-neutral resource management.

Additional acceptance covers unknown adapters, escaping file paths, changed content under the same version, edits after validation, missing/revoked dependencies, partial publication, upgrades during runs, attempted approval bypass and runtimes unable to satisfy completion requirements. Use a flow never encoded in source to demonstrate extension through declarations.

## 10 Research baseline

The December 9 source review used local xpert-plugins at `571cc526` and Release Video 2.4.0, whose directory had no uncommitted changes. Xpert at `de2c261b8` was compared with the local P8 worktree. Agent Project schemas, parser, sequential-flow constraints, evidence service and SDK Pipeline capability match between them. The P8 configuration/start services additionally contain app-default configuration and original-conversation wiring. Both retain configuration access checks, immutable definitions and binding checks.

This is a source-backed proposal. New resources, tools and general stages await implementation and runtime acceptance. It revises the direction of the [earlier implementation sequence](2026-12-09-implementation-sequence-en.md). The [remaining-work inventory](2026-12-09-remaining-work-en.md) retains other open items.
