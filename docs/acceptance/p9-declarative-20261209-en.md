# P9-DECLARATIVE steps 1–6 acceptance

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

[中文](p9-declarative-20261209.md) · [Implementation plan](../plans/2026-12-09-platform-pipeline-authoring-en.md)

December 9, 2026. The user explicitly approved implementing steps 1–6 in order with test acceptance. This historical record covers steps 1–6; the subsequently approved management UI and coordinating Assistant integration have a separate [step 7 record](p9-step7-20261209-en.md).

## Implementation and ownership

- Xpert worktree: `<worktrees>/pipeline-authoring/xpert`, branch `codex/pipeline-authoring`, baseline `3d15ec60e8be` including merged P8. Checks cover the current uncommitted changes.
- LoopFactory changes are documentation only. Coding-specific behavior remains outside the platform.
- Feature guides live in Xpert at `docs/en/guides/project-pipelines/declarative-authoring.mdx` and its Chinese counterpart.
- `docs/examples/pipeline-authoring/file-sops/` contains complete JSON/YAML packages with sequential delivery and parallel draft templates for existing `platform/general` projects.

| Step | Delivered behavior |
| --- | --- |
| 1 Contracts | Xpert extension v4, independent `pipelineTemplates`, exact resource references, publication inputs and durable receipts; v1/2/3 compatibility |
| 2 Parser/catalog | Native DSL/forms, stage/Skill content digests, one catalog for native contributions, Project Apps and multiple SOP templates |
| 3 Discovery/validation | Actual scoped registries, distinct capability/adapter/input/graph diagnostics, no business operation execution |
| 4 Publication | Authorized Volume reads, bounded snapshots and second digest, idempotency, atomic receipt, reconciliation and recovery |
| 5 Binding/runtime | Pinned package/component, form-only configuration edits, historical retention, exact file-stage resources, existing acceptance and P8 behavior |
| 6 Assistant tools | Configurable `pipeline-authoring` with six generic tools, reusing existing file editing and start/result tools |

New tools require `changeSummary`, capture trusted identity and recheck authorization. Recoverable errors remain structured observations; cancellation and interrupts retain their lifecycle semantics. No mandatory tool sequence or new plugin-facing SDK Capability was introduced.

## Automated checks

| Check | Result | Coverage |
| --- | --- | --- |
| Contracts and configuration forms | 2 suites, 22 passed | Strict declarations, versions, paths, identities and forms |
| Complete Agent Plugin regression | 56 suites, 520 passed | Templates, legacy packages, catalog, publication, authorization, snapshots, evidence and cleanup; real PostgreSQL and release-video fixtures enabled |
| Platform tools, DI, catalog and P8 | 8 suites, 103 passed | Shared registry module wiring, configuration identity, tools-to-native-runtime integration, launch context and original-conversation events |
| Live-feedback regression | 4 suites, 44 passed | Exact template references, declared form keys, definitive preflight outcomes, corrected retries, actual DI and native execution |
| Native managed/default configuration | 2 suites, 86 passed, 1 existing skipped | Scheduling, idempotent configuration, execution and recovery |
| Database migrations | passed | Fresh install, historical Entity/SQL upgrade, preserved rows, repeat apply/verify, drift rejection and SQL-managed constraints |
| Contracts/SDK artifact consumers | passed | All public CJS/ESM entries; strict node, NodeNext and bundler TypeScript consumers |
| Complete isolated Desktop validation | 740 tests: 714 passed, 26 platform-dependent skipped | Dependency isolation, installed checks, all tests, typecheck and renderer build |

Database fixtures use a dedicated container and random schemas, preserving the local business database. Integration tests invoke actual middleware tools, package storage, transactions, Definition/Binding and the native scheduler. Business executors are explicit neutral fixtures, not real model calls.

The end-to-end test publishes v1, repeats configuration with the same receipt, starts parallel work, then publishes and selects v2. Both v1 operations keep their original instructions while v2 reads new content. Recovery checks cover concurrent identical requests, immutable-version conflicts, rollback, lost responses after commit and receipt lookup through a reconstructed service with a separate database connection.

## Local deployment and live Assistant

Live model integration and database verification passed. The standard build, official schema apply/verify, service startup and API health check succeeded. The existing business database and plugin storage were used with a dedicated Assistant and general project, preserving ordinary projects, model settings and Coding accounts.

The Assistant used the existing `qwen3.7-plus` model to create its own four-file package in `sops/p9-authored` from supplied references. It corrected unused executor and form slots based on validation diagnostics; reference contents remained unchanged. It then used platform tools to publish, inspect the durable receipt, configure, start and read the result. Verification found exactly one published receipt, one project binding and one completed run, with the exact published resource retained in the run snapshot. P8 delivered the completion event to the starting conversation, settled the delivery and completed both Assistant executions successfully.

This was not one uninterrupted model run. The first two attempts repeated calls with inadequate diagnostics and exhausted graph step limits. After the diagnostic fix, the model service rejected the accumulated repetitive history. Files, receipts and failed attempts were preserved; a new conversation in the same project recovered from the original publication receipt and completed the flow. No declarations were manually corrected and no configuration or start tools were invoked on the Assistant’s behalf. The dedicated acceptance Assistant’s graph step limit changed from 100 to 200; its model and permissions stayed unchanged.

The live smoke uses only a terminal node and generated zero business operations. It verifies file authoring, publication, configuration, startup and event delivery. Parallel execution, immutable versions and resource handoff are covered by the real PostgreSQL/native-scheduler tests using explicit neutral executors. This record does not claim live Coding or external CLI business acceptance.

## Fixes found during acceptance

- The historical database fixture initially pre-created the new receipt table. It now classifies that table as post-baseline so the official migration creates and protects it during legacy adoption.
- The existing Desktop catalog gains the `pipeline_template` label in four languages. This does not implement step 7.
- Full service startup revealed that validation could not access registries private to the project module. A shared `ProjectPipelineRegistryModule` now supplies one instance to authoring and execution; the DI regression checks explicit imports and absence of duplicate providers.
- The new checkout had local React peer and cross-checkout framework class identity conflicts. Recorded `node_modules` alignment resolved them without manifest or lockfile edits. Startup recovery preserves failure records and uses the existing one-attempt retry semantics.

- Live model testing exposed native validation reduced to `custom` and configuration errors reduced to `HTTP_400`. Diagnostics now preserve machine codes, field paths, declared references and form keys, distinguish `not_applied` from `not_confirmed`, and include clearer parameter descriptions with HTTP/tool regressions.

## Boundaries and follow-up

- This release exposes project workareas. Publication/receipt lookup require resource administration; configuration requires project management. Ordinary-member publication, project-private packages and unattended delegation remain follow-up authorization features.
- Publication reports `runtimeReadiness: not_checked`. Start still checks current authority, actual Assistants/Runtimes and dependencies.
- Declarations compose installed capabilities. Coding operations, candidate collections, review, Git/PR and CI semantics remain domain adapters.
- Step 7 UI and permanent integration into LoopFactory's coordinating Assistant template were completed in the [subsequent acceptance](p9-step7-20261209-en.md). The separate steps 1–6 acceptance Assistant does not replace ordinary Assistants.
- No remote release or production deployment was performed. Keep v4 readers available once runs reference these resources.

## Reproduction evidence

Tests are under Xpert's `agent-plugin/pipeline-templates/`, `agent-plugin/publication/`, `xpert-project/plugins/pipeline-authoring/` and `pipeline-authoring.postgres.spec.ts`. Run migrations through `node tools/scripts/test-schema-migrations.cjs` and Desktop through the complete isolated entry point in `.deploy/desktop/README.md`.

Test logs, identities, conversations, artifacts and receipts are kept outside version control. Counts are per command. Repeated runs overlap.
