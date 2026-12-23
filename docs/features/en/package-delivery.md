# Local package delivery

[中文](../zh-CN/package-delivery.md) · [English](../en/package-delivery.md) · [Index](index.md)

Create a 1.1.0 binding for new cases. Existing 1.0.0 instances retain their pinned definition and history. Business acceptance results below refer to the earlier version.

## From requirements to the original package

`loopfactory.package-local@1.1.0` accepts revisioned requirements in the current project. A Case represents the requirement; the platform owns rounds and executions. Six independent assistants handle implementation coordination, execution verification, correctness review, security review, finding verification and delivery.

1. The coordinator selects an authorized Coding Runtime and dispatches a Project Task. Codex implements, tests, packages and writes the file handoff.
2. The service verifies the original invocation, paths, sizes, hashes and producer operation before sealing a separate candidate directory.
3. An independent verifier tests and installs the original package; three review roles inspect the same fixed source candidate.
4. Requests for information block progress. Rework ends the round and waits for complete revised requirements to open a new round. New candidates require fresh verification and review.
5. The delivery assistant preserves the verified installable package byte for byte and creates the configured delivery archive. The step completes after it checks the files and seals the manifest.

## Download the deliverables

Choose **Delivery format** in the pipeline configuration. **ZIP and individual files** lists the archive first and offers separate downloads for the original files. This default also applies to existing configurations without a format. The other options are **ZIP only** and **Individual files only**.

The ZIP always includes the original installable package. Under **Include in ZIP alongside the installable package**, select source and documentation, tests, or verification and review reports. All three are included by default. Reports go in `reports/`. If the ZIP exceeds 24 MiB, export fails. Reduce the selected contents or use individual files for the next run.

Download from the **Delivery files** card in the original conversation or open the export node, select **View task**, and switch to **Outputs**. Both locations read the same sealed files and check access again at download time. Past deliveries retain their original manifests.

## Recovery and limits

The entry automatically selects the only matching binding in the project. If several match, choose one explicitly. An invalid choice is never replaced. Retries with the same `requestKey` must preserve the title, binding and complete initial requirement. Even after rework, the entry checks the first round’s requirement and never recreates a missing original file. If the start outcome is unknown, inspect the original Case and instance before retrying.

Use `file_delivery_get` to compare the saved requirement version (`revision`) with the current round (`roundSequence`). The tool reports `requirementState` as `current` only when both the round sequence and input digest match the saved requirement. It reports `unconfirmed` if no instance is linked or the current round does not confirm the saved requirement. This read never advances the pipeline.

After `file_revision_unconfirmed`, inspect the original Case first. If access is denied, report the restriction. While the saved revision is unconfirmed, `file_revision_pending` prevents skipping ahead. For an authorized retry, reuse the original `expectedRevision` and the complete revised requirement. If the current round already uses that revision, the retry returns that round without requesting another one.

In `file_delivery_get`, `nativeModelBudget` covers platform-native model calls and tokens across the instance. External Coding CLI usage is excluded. A true `admissionBlocked` means new calls cannot currently be admitted. Reservations alone can cause this. Only an open `MODEL_BUDGET_EXCEEDED` blocker for the current round prompts `report_model_budget_blocker`. Report it to the user. Reading progress never changes the limit or retries the work.

Version 1.1.0 combines dispatch, observation and candidate sealing in one implementation node. Each attempt registers one Project Task execution and its invocation. The platform controls cancellation of the assistant task tree. Child notifications reuse the existing registration.

- A settled failure with matching execution, runtime and control evidence enables a retry on the same node in the same round. The default limit is two attempts including the first. The new attempt gets a separate conversation, task registration and working directory. The original failure remains in the history.
- For missing registrations, unknown outcomes or conflicting evidence, inspect the original operation. Interrupted collection resumes from the same successful invocation. On failed nodes, use “Recover completed result” when available to collect existing work without another execution.
- Verification and review can still request rework. Start a new round with a revised requirement in that case. A technical retry preserves the requirement version.

After the coding executor finishes, the system checks the review bundle against the confirmed candidate manifest. A declared size above 5 MB ends the attempt with a specific error. Once the digest matches, invalid JSON, invalid fields, and missing or duplicate source mappings also end the attempt. If the file cannot be read or the digest differs, the original execution stays under observation without a new dispatch.

### Continuing after an API restart

Open the failed node in the current round. Once the platform confirms that the original execution stopped, a project manager can select **Recover completed result**. Independent verification reads the sealed report and its test evidence. Correctness, security and final review require completed reviews on the original snapshot. Final review also checks both upstream reports. Export verifies the existing delivery receipt and files without exporting again. Drafts, mismatched attempts and modified files cannot advance the workflow.

If no result can be recovered, use a same-round retry only when the platform offers it. A missing tool callback allows evidence recovery only. When dispatch or termination remains unconfirmed, wait for the platform to inspect the original task.

Before export, LoopFactory matches the case, requirement revision, pipeline instance, run and round. It checks the candidate, verification and final review against the evidence accepted by the current completed nodes. If an input changes during export, the old evidence cannot produce a successful receipt. Check the results selected for the current round.

Retries and output collection recheck the sealed manifest and the files it references. `sealed_file_missing` indicates a missing file and `sealed_file_changed` indicates changed content. Check the originals and restore the exact bytes before retrying. Duplicate callbacks never rebuild the package or recreate missing files. Earlier receipts that list only packages still allow downloads and retain their original digests.

Reads recheck project access, ownership, hash and size. Candidate limits are 24 MiB per file and 64 MiB total; verification evidence allows up to 32 files of 256 KiB each. Larger artifacts need further design. Delivery remains `agent-report-only`: it does not formally accept a task, push remotely, merge or publish to production.

## Validation scope

Local runs with the single plugin covered successful delivery, defect-driven rework, idempotent revision, fresh review in a new round and original-package digest checks. Automated tests also cover concurrent starts, lost revision receipts, conflicting cancellation evidence and budget rejection. End-to-end coverage of these cases in combination remains incomplete.

## Source and acceptance evidence

- [Pipeline](../../../packages/coding-project/src/file-delivery/pipeline.ts)
- [Cases and receipts](../../../packages/coding-project/src/file-delivery/store.ts)
- [Files](../../../packages/coding-project/src/file-delivery/files.ts)
- [File delivery contracts](../../../packages/coding-project/src/file-delivery/contracts.ts)
- [Single-plugin acceptance](../../../docs/implementation/unified-first-use.md)

## Run Codex on a Pro Computer

Install Agent Runtimes, LoopFactory and the optional LoopFactory Computer plugin in the system tenant. Confirm that each plugin has loaded. Enable the Computer environment and capability for the implementation coordinator, publish it and verify access to the owner's Computer and project directory. Open the local package pipeline under Tasks → Pipeline → Configure pipeline, choose **Implementation runtime** and save.

- **Codex · Computer account** uses a personal Computer. Sign in under Codex account settings on the Computer you own and check the connection.
- **Codex · Computer platform model** uses the model authorized by the host. Verify workspace model access before dispatch.
- **Automatic · sandbox** keeps the sandbox handoff. Computer choices appear only when the adapter is installed.

Send the requirement in the local package workbench and inspect coding activity in the implementation task. Independent verification still runs in the isolated sandbox. If a source or an immutable version cannot be verified, inspect the selected binding, account and original task before retrying. Check that the delivery task and the original conversation provide the same ZIP.

If Codex succeeded but the coordinator failed before registering the task, use the original node's action to verify the existing result and continue. The pipeline checks the dispatch record, execution identity and file versions before sealing the candidate. If evidence is incomplete, inspect the original run before authorizing any further work.
