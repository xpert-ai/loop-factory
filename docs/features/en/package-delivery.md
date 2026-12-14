# Local package delivery

[中文](../zh-CN/package-delivery.md) · [English](../en/package-delivery.md) · [Index](index.md)

Reviewed on 2026-12-09. Acceptance statements refer to existing records; this documentation review did not rerun business acceptance.

## From requirements to the original package

`loopfactory.package-local@1.0.0` accepts revisioned requirements in the current project. A Case represents the requirement; the platform owns rounds and executions. Six independent assistants handle implementation coordination, execution verification, correctness review, security review, finding verification and delivery.

1. The coordinator selects an authorized Coding Runtime and dispatches a Project Task. Codex implements, tests, packages and writes the file handoff.
2. The service verifies the original invocation, paths, sizes, hashes and producer operation before sealing a separate candidate directory.
3. An independent verifier tests and installs the original package; three review roles inspect the same fixed source candidate.
4. Requests for information block progress. Rework ends the round and waits for complete revised requirements to open a new round. New candidates require fresh verification and review.
5. The delivery assistant exports the verified original package, source/tests and reports with a manifest and receipt, without repackaging.

## Recovery and limits

The entry can select a unique binding in the current project. Multiple bindings require a choice; an explicitly invalid binding is never replaced. Pre-start preparation failure differs from an unknown start outcome. Unknown results require reading the Case/instance associated with the same request before any replay. Identical revision retries reuse the same new round.

Implementation waiting observes the original invocation. If a child notification wakes the coordinator after a valid dispatch receipt has been sealed, it ends its coordination role without redispatching. Technical retries retain failed attempts and are distinct from business rework.

Before export, LoopFactory matches the case, requirement revision, pipeline instance, run and round. It checks the candidate, verification and final review against the evidence accepted by the current completed nodes. If an input changes during export, the old evidence cannot produce a successful receipt. Check the results selected for the current round.

Retries and output collection recheck the sealed manifest and the files it references. `sealed_file_missing` indicates a missing file and `sealed_file_changed` indicates changed content. Check the originals and restore the exact bytes before retrying. Duplicate callbacks never rebuild the package or recreate missing files. Earlier receipts that list only packages still allow downloads and retain their original digests.

Reads recheck project access, ownership, hash and size. Candidate limits are 24 MiB per file and 64 MiB total; verification evidence allows up to 32 files of 256 KiB each. Larger artifacts need further design. Delivery remains `agent-report-only`: it does not formally accept a task, push remotely, merge or publish to production.

## Validation scope

The single-plugin environment has real acceptance for success, defect-driven rework, idempotent revision, fresh review in a new round and original-package digest matching. December 9 records also cover entry recovery and fixed-SOP checks. The full exception/concurrency/budget matrix remains open. Current catalog source says `scenario-adapter`; the old design page's `pending-acceptance` label was stale.

## Source and acceptance evidence

- [Pipeline](../../../packages/coding-project/src/file-delivery/pipeline.ts)
- [Cases and receipts](../../../packages/coding-project/src/file-delivery/store.ts)
- [Files](../../../packages/coding-project/src/file-delivery/files.ts)
- [Detailed file contract](../../../docs/product-design/processes/package-local.md)
- [Single-plugin acceptance](../../../docs/implementation/unified-first-use.md)
