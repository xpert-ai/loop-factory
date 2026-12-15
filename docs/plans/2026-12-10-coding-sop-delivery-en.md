# Coding SOP file delivery: approved implementation scope

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

[中文](2026-12-10-coding-sop-delivery.md) · [Previous real acceptance](../acceptance/p9-coding-sop-20261209-en.md)

On 2026-12-10 the user approved these six steps in order, including real end-to-end Coding SOP acceptance. They address the delivery, acceptance, diagnostics and native execution projection gaps observed in the previous run. Migrating existing SOPs to files is not required.

Status: all six steps are implemented, locally deployed and passed corrected real end-to-end acceptance. The [acceptance record](../acceptance/p9-delivery-20261210-en.md) preserves failed attempts, operator guidance, skipped tests and the path limitation. This document retains the approved scope and does not authorize a subsequent public release.

| Step | Change | Owner and boundary |
| --- | --- | --- |
| 1 | Describe Runtime file/report/recovery capabilities and persist structured required files, operation identity and review requirements | Platform contracts/SDK; discovery is neither authorization nor execution-review support |
| 2 | Consume standard delivery, read the original sandbox files, commit immutable Artifact versions and return standard results | LoopFactory uses existing public Sandbox, Artifacts and Artifact Content APIs; NsJail remains domain-neutral |
| 3 | Add optional passive Provider delivery recovery under the original Invocation, provider, scope and revision | Existing platform recovery endpoint and Runner path remain; no Coding replay or start capability |
| 4 | Validate required immutable files, names, scope and declared review requirements before accepting a file-stage summary | Platform task boundary; ordinary tasks and historical decisions retain their semantics; generic edits cannot remove host requirements |
| 5 | Preserve execution outcome separately from collection failure, retain concrete codes in existing result/event context, reconcile native task projections during authorized inspection | Existing control commands and CAS; no second scheduler or replay from uncertainty |
| 6 | Improve coordinator context, then let the general Assistant author and execute a new SOP with real implementation and independent verification | LoopFactory provides Coding guidance; the platform provides tools. Verify declaration versions, immutable candidate hashes, separate Coding Invocations, formal acceptance and whole-Pipeline completion |

## Principles and limits

Artifact ownership follows the original execution user and project, preserving the established task evidence checks. Workarea files are editable materials; published resources and delivered Artifact versions are immutable evidence. A path, CLI pass or invocation-result reference does not replace a required Artifact. The host enforces scope, revisions and duplicate-effect protection; Agents choose stages, implementation, tests and recoverable corrections from observations.

Execution success, collection success, formal task acceptance, independent test results and Pipeline completion are distinct. Recovery cannot replace a fixed file selection. A files request without paths can later supply an authorized selection. Recovery reads the original execution and reuses a stable version key; changed source bytes are rejected.

Codex currently supports files and reports, not host-generated archives. The CLI can create a `.tgz` and deliver it as an ordinary file. Limits are 4 MiB per file, 24 MiB total and 30 files, with unique names for stage outputs. Separate Codex verification does not certify the platform execution-review protocol. Existing gates must remain intact.

Historical failed runs and decisions remain. Local deployment and acceptance are authorized; Git push, npm publication and production deployment are outside this work.

## Data and compatibility

A nullable `xpert_project_task.fileDelivery` JSONB column uses an idempotent SQL migration and read-only verification. Old tasks remain null. SDK capabilities and Provider recovery are optional; the existing Runner branch remains. LoopFactory is a private preview using paired candidate SDK builds; local validation does not establish compatibility with published npm packages.

The general template becomes 4 / manifest 4.0.0 and the file coordinator becomes 2 / manifest 2.0.0. Installed Assistants require public editing/synchronization and publication, preserving models, environments and accounts. Refreshing the plugin does not itself update installed Assistants.
