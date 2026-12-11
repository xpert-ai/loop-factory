# SOP authoring and version management

[中文](../zh-CN/sop-authoring.md) · [Feature index](index.md)

The general LoopFactory Assistant can plan SOPs in a selected project, edit workarea files and use Xpert Platform's `pipeline-authoring` tools to validate, publish and configure pipelines. The platform owns declarations, authorization, immutable versions and scheduling. LoopFactory supplies Coding capabilities and planning guidance.

## Workflow

1. Select a Coding project you can manage. Without a project, the Assistant can discover resources; authoring and execution require an explicit project.
2. Describe objectives, inputs, outputs, review requirements and delivery scope. The Assistant discovers actual templates, adapters and available Assistant/Runtime targets, then chooses whether to reuse or author a package.
3. Use Agent Plugins extension version 4 with `pipelineTemplates`. Edit `plugin.json`, the SOP declaration, native pipeline, form and stage instructions in Project Files. Give a custom copy its own package identity.
4. Publication creates an immutable resource version and durable receipt. Configuration selects that version and declared form values; starting remains a separate action. Query the original request after an uncertain publication outcome instead of duplicating side effects.
5. Open **Plugins → Agent Plugins → Pipeline templates** to inspect sources, versions, dependencies, visible project usage, files and differences. Copy a complete package, validate, publish, inspect receipts or disable its source there.
6. Include historical file versions in the project Pipeline configuration dialog to create a new binding from an older version. Existing runs and evidence keep their original references.

## Integration and permissions

The general Assistant template is version `9`, with manifest `9.0.0`. It includes context compression, todos, the LoopFactory catalog, account management and platform `SandboxFile`, `pipeline-authoring` and `project-tasks` middleware. The model chooses tools from observations; no fixed call sequence is coded. Existing Assistants need explicit platform template synchronization and publication; a plugin update alone does not rewrite them.

The general Assistant configures `project-tasks.tools` for pipeline startup and read-only queries only; stage Assistants dispatch children and make formal decisions. Stage completion requires acceptance of the original summary; accepting only a child does not advance the pipeline.

Copying uses the authorized Project Volume and preserves edited files. Publication and unified resource management require resource administration in the current scope; project configuration requires management access. These tools do not automatically change models, accounts, environments or role bindings. Publishing an SOP does not authorize Git push, PR creation, npm release or service deployment.

## Coding file delivery

Candidate, stage and Invocation locations are cumulative requirements, not substitutes. Execution guidance requires path, size and hash checks; the stage must inspect the requested candidate and stage files and cannot accept a missing required location merely because another copy passes tests.

The file coordinator template is `6` / manifest `6.0.0` and includes file tools. It receives the platform summary and required filenames, then delegates real Coding to a Runtime supporting files. Codex commits selected original-execution files as immutable Artifacts. Before stage acceptance, the platform validates required files and scope; a successful CLI report alone cannot satisfy missing evidence.

Failed collection can be recovered on the original Invocation without rerunning Coding. Recovery reuses original version identities and rejects changed candidate bytes. The next stage receives accepted filenames and SHA-256 values so the verifier can check the actual candidate before its own tests. Independent verification and formal execution-review certification remain distinct, preserving existing gates. See the [six-step supplement](../../plans/2026-12-10-coding-sop-delivery-en.md).

Platform stage paths are planned output destinations that executors must create, not observed input locations. Before verification, coordinators inspect predecessor results and actual files, then pass confirmed paths and accepted hashes. Project paths resolve from the Runtime workspace root; delivery paths resolve from the Invocation handoff directory. Artifact export does not automatically populate planned Project paths.

## Implementation limits

Declarations compose installed capabilities with compatible inputs and outputs; they cannot register executable server code. Native code SOPs remain discoverable in the project catalog but have no editable file package. Converting an existing Coding SOP is optional, needed only when the Assistant must edit that workflow. Such conversion requires checking domain entry points, subject creation, independent roles and file contracts. New declaration authoring does not require migrating existing workflows. For example, the local-package entry still validates its fixed native templateRef.

[Local integration acceptance](../../acceptance/p9-step7-20261209-en.md) separates resource control flow, UI and Coding business acceptance. A completed terminal graph establishes authoring, publication, binding, startup and event delivery only; it does not establish implementation, independent testing or software delivery. Existing Coding scenarios retain formal acceptance, independent review and human gates.

[Source](../../../packages/loopfactory/src/template.ts) · [Platform plan](../../plans/2026-12-09-platform-pipeline-authoring.md)

The latest [unattended Coding SOP acceptance](../../acceptance/p9-paths-unattended-20261210-en.md) passed. Trial seven used one initial request: the general Assistant authored, published, configured and started a new SOP; separate Codex executions implemented and independently verified it, both summaries were formally accepted, ten immutable Artifacts matched 17 Project files, and the completed Pipeline resumed the original conversation. Offline checks passed 50 cases; the original npm package installed offline and passed the unchanged 33 external cases. Six earlier failures and between-trial fixes remain, alongside the separate [previous assisted acceptance](../../acceptance/p9-delivery-20261210-en.md). Independent execution is not execution-review certification.
