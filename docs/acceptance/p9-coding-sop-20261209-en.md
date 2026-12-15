# New Coding SOP and real implementation acceptance

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

[中文](p9-coding-sop-20261209.md) · [SOP feature guide](../features/en/sop-authoring.md)

December 9, 2026. The existing general Assistant, `qwen3.7-plus`, LoopFactory Codex and local NsJail were used in a new isolated Coding project. No existing SOP was migrated, product source changed, model switched, account reauthenticated, code committed or remote release performed.

**Real coding and package tests passed; the complete new SOP did not pass acceptance.** Publication, configuration and startup occurred, but immutable file evidence did not reach the file-stage acceptance path. The independent verification stage never started.

## Execution and tests

The bounded task was a zero-dependency ESM package, `loopfactory-interval-normalizer@1.0.0`, exporting `normalizeIntervals(ranges)`. It sorts and merges overlapping or adjacent closed safe-integer intervals without mutating input, and rejects invalid types, tuple lengths, endpoints and reversed intervals with `TypeError`.

The actual Assistant authored package `p9-coding-intervals-20261209`, component `coding`, and implementation/verification stages from existing platform examples. The operator did not write its SOP or business implementation.

The first attempt selected incompatible operation ports, retained the example's general-project applicability and requested unavailable formal execution review. The Assistant corrected ports but published v1 with the wrong project type, then incorrectly configured an existing native template. Its start attempts were rejected before creating a run; the turn reached its 320-step limit. After factual diagnostic feedback in the original conversation, the Assistant authored v1.1.0 for the actual Coding project, using the platform document subject and file-stage adapters. It retained ordinary task acceptance and a separate testing requirement without changing existing SOP gates. This was assisted recovery, not uninterrupted first-attempt autonomy.

There were two declaration versions, two publication receipts, two project bindings and one actual Pipeline run. The mistakenly selected native binding never ran. The new SOP dispatched one actual Codex implementation Invocation, which succeeded and produced source, documentation, tests, logs and a local npm archive. The CLI reported 10 passing tests and an offline installation check.

The operator downloaded six files through authorized APIs and verified that all four files in the original 1,991-byte archive matched source bytes. In a network-disabled, read-only, non-root Node.js 20.20.2 container, the original archive passed its 10 tests plus 33 independent checks, including safe-integer boundaries, invalid input, frozen input, fresh nested arrays, idempotence and a finite-set oracle across 200 samples. Total: **43 passed, 0 failed, 0 skipped**. These extra checks were operator verification, not the unexecuted SOP verification stage.

Archive SHA-256: `d17e9e4357a214b466da8a2da40e01dc85674abf43dd284c89c7a70e5df9d068`.

## Integration failures

- The stage requested standard file delivery. `LoopFactoryCodex` returned its own file handoff in `result.data`, without host-issued `result.artifacts` or a completed export receipt. It does not consume the standard delivery selection. Recovery requires an original `handle.runner`, while this provider uses a sandbox receipt; the actual recovery returned `DeliveryRecoveryUnavailable`.
- Ordinary implementation and summary acceptance decisions were saved with invocation-result evidence but no Artifacts. File-stage collection returned `UNIQUE_OUTPUT_FILES_REQUIRED`, preserving those decisions. The declared `implement.md` was not part of immutable stage evidence. Presenting files does not repair that evidence chain.
- The general Assistant misinterpreted `pipeline.error` / `unknown` plus an active run as ordinary scheduling delay. The implementation node was not completed and verification never ran. Completion claims must follow actual collection results.

Relevant sources are LoopFactory `packages/coding-runtimes/src/codex.ts` and `handoff.ts`, and Xpert `agent-invocation/invocation-delivery-recovery.ts`, `agent-plugin/projects/project-evidence.service.ts` and `xpert-project/commands/handlers/read-project-task-acceptance.handler.ts`. No checks were bypassed and no database state was repaired directly.

## Cleanup and next steps

After preserving receipts and evidence, the stalled test Pipeline was cancelled through its official endpoint. Its final state is `cancelled`, not `completed`. Codex remains `succeeded`; both accounts are ready and unoccupied, and reference files are unchanged. The last native `xpert-task` Invocation projection remained `unknown`; it was not rewritten to success, and cancelling the Pipeline does not establish repair of every historical projection.

Next, implement standard Runtime file delivery with immutable Artifact references, clear failures and recovery without rerunning coding. Prefer existing public Project Files/Artifacts APIs; separately review any demonstrated platform Runtime protocol gap. Stage Assistants must honor the assigned summary and output paths, and the general Assistant must handle applicability, Runtime capabilities and collection errors correctly. Re-run with a new immutable version and require implementation, independent verification and Pipeline completion.

Existing Coding SOP migration is optional and needed only when their definitions must become editable by the Assistant. This failure concerns the new declaration's integration with the current Runtime delivery path.

Test logs, identities, conversations, artifacts and receipts are kept outside version control.

Follow-up: the six-step supplement approved on 2026-12-10 is complete. A corrected new v1.1.0 SOP passed implementation, independent verification and full workflow acceptance; see the [new acceptance record](p9-delivery-20261210-en.md). This document continues to record the original unsuccessful run.
