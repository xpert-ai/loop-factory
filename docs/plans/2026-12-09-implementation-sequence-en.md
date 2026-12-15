# Implementation sequence for the next phase

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

> The requested direction now emphasizes declarative SOPs, a unified built-in catalog and Assistant-led planning. Xpert Platform provides generic tools; LoopFactory configures them on its coordinating Assistant with Coding guidance and templates, and supplies domain execution capabilities. This page retains the earlier analysis and inventory. Follow the [declarative proposal](2026-12-09-declarative-sop-authoring-en.md) for the revised sequence. Concrete platform additions still require review.

[中文](2026-12-09-implementation-sequence.md) · [Remaining work](2026-12-09-remaining-work-en.md)

For LoopFactory at `c4d2888` on December 9, 2026, start with **local verification and review of a fixed feature-pr candidate**. This establishes whether the independent verifier and reviewers see precisely the Git commit that will reach the PR. Restoring remote CI and completing human archival acceptance for Code Review can proceed in parallel.

## Delivery sequence and dependencies

| Batch | Deliverable and owner | Dependency | Acceptance evidence |
| --- | --- | --- | --- |
| 1 · Local candidate | Software Delivery owns the SOP. Reuse Coding Project task/file handoff and the Code Review roles. Bind the requirement revision, target repository, base/head, transferable Git objects and review snapshot to the same round | Paired local host and a small Git fixture | An ordinary source change goes through independent verification and review. The sealed candidate reproduces the same commit and diff. Substituting an input blocks delivery |
| 2 · PR creation and CI | Add human authorization for the reviewed candidate, branch and PR creation, read-back and a CI wait. GitHub with a same-repository branch is the proposed first target | Batch 1, an authorized test repository, project Connector and a trusted CI check | One PR after confirmation. The receipt matches repository, base, head and URL. Delivery ends at a reviewable PR after the required checks pass for that head |
| 3 · Rework and recovery | Advance the same Case and PR into another round. Require the remote branch to match the expected previous head and bind fresh review, approval and CI to the new candidate | Batch 2 can create and inspect a PR | Rework advances the same PR. Old approval expires. Concurrent changes block overwrite. Losing the write acknowledgement can be reconciled against the original PR with a read |
| Parallel · Code Review | Verify local human archival, then run original acceptance scenario A on an authorized test PR | Existing review template, permission for the specific external comment | An authorized user archives the exact snapshot. The PR path records head, CI, approval and one comment. Subsequent observation leaves the comment count at one |
| Parallel · Reproducible CI | LoopFactory owns CI. Xpert supplies the matching SDK archive or compatible public release | The local archive matches the lockfile. A clean runner needs a retrievable source | Clean CI verifies integrity, frozen installation, database tests, build and archive loading outside the workspace. Retain the run link. Public release has separate prerequisites |

Batch 1 can use the paired SDK. Real acceptance of batch 2 needs repository access and CI. Posting a review comment requires its own permission. Mark feature-pr runnable after real acceptance of batches 2 and 3. The full design includes requirement risk assessment, scope confirmation when needed, independent verification and review, and authorization before external delivery. [Overall plan, sections 8.2 and 14](2026-12-07-loopfactory-plan.md)

## First implementation batch

1. **Build a small fixed fixture.** Produce base and head commits for a text change and a regression test. Pin the requirement revision, repository and base in the task. Seal a Git bundle that can reproduce the commit, file digests and the review snapshot in authorized project files. Include a deletion or rename to exercise differences that final file contents alone can miss.
2. **Exercise the normal entry.** Bind the new template in an acceptance project and start a Case through the dedicated entry assistant. Let native Pipeline schedule implementation, verification, correctness, security and final review. Feed the same sealed candidate to verification and review. Extend preflight to check the configured coding source and repository target. Keep the catalog accurate about availability.
3. **Record the batch result.** Capture Case/round, base/head, bundle digest, verification result, final review and native execution references. Exercise a passing candidate, a bundle/diff mismatch that blocks delivery, a rework decision that waits for revised requirements, and an old-round report rejected at delivery. Run the existing package-local regression for original-package export.

## What can be reused

| Source finding | Implementation consequence |
| --- | --- |
| Case identity, binding selection and roles assume package-local. Sealing requires a package file. The digest covers files and the review snapshot | Reuse ownership checks, hashing and sealing. Give PR candidates their own contract and verify the complete base-to-head diff against the Git objects. [Case store](../../packages/coding-project/src/file-delivery/store.ts) · [Candidate sealing](../../packages/coding-project/src/file-delivery/implementation.ts) |
| Local Code Review stages accept fixed snapshots from another pipeline and seal role findings. Package delivery already wires their ports | Bind correctness, security and final review in the new pipeline. Keep independent execution evidence tied to the same digest. [Review stages](../../packages/code-review/src/pipeline/local-stages.ts) · [Existing wiring](../../packages/coding-project/src/file-delivery/pipeline.ts) |
| Coding Project Git delivery requires its original operation, deployment evidence, approval and Connector. The GitHub client can reconcile a lost PR creation response. The push hook only permits creating a branch | Reuse client queries and PR creation with explicit feature-pr authorization, repository, candidate and operation identity. Batch 3 needs an atomic update conditional on the previous head. Preserve creation-only behavior for the original template. [Git service](../../packages/coding-project/src/git.ts) · [GitHub client](../../packages/coding-project/src/git-github.ts) · [Push constraint](../../packages/coding-project/src/git-process.ts) |
| feature-pr has no template references. The coding-source preflight check currently applies only to package-local | Wire the template, entry and setup checks together. Record configuration, actual execution and real PR delivery evidence separately. [Catalog](../../packages/loopfactory/src/catalog.ts) · [Preflight](../../packages/loopfactory/src/preflight.ts) |

## Remote CI blocker

Both runs for this commit stopped during preview SDK preparation. Their effective `LOOPFACTORY_PREVIEW_SDK_URL` was empty. A read-only check confirmed that local `artifacts/host-sdk/xpert-ai-plugin-sdk-3.40.0.tgz` has 547864 bytes and matches the lockfile SHA-512. Identify an approved HTTPS source readable by CI, then validate the ordinary CI workflow. The Release workflow proceeds to Changesets. Public publication also requires a tested public SDK and a matching minimum peer version. [CI run](https://github.com/xpert-ai/loop-factory/actions/runs/48256494398) · [Release run](https://github.com/xpert-ai/loop-factory/actions/runs/48256494409) · [SDK verification](../../tools/ci-sdk.mjs) · [Release checks](../../tools/release.mjs)

## Subsequent work

- Schedule browser file saving and native Desktop navigation for P8, clean Runner image acceptance, account revocation and Runner loss independently. Include candidate tampering, cross-project access, concurrency and lost write acknowledgements in the relevant feature-pr batch.
- If expanding PR delivery coverage is the priority, follow with bugfix and its before/after regression evidence. Frontend requires a preview environment and human preview gate. Release requires a fixed candidate and authorized target. Design can proceed independently and produce frozen requirements for implementation.
- Start Claude, personal Runner and specific external environment adapters when their execution, authentication and recovery scenarios are needed. Consider P2/P3 once a concrete public-interface gap can be reproduced. The existing Gitea merge/release regression can proceed independently. [Remaining scope](2026-12-09-remaining-work-en.md)

This is a proposed sequence with future acceptance criteria. GitHub is the proposed first remote target. This analysis checked source constraints, remote failure logs and the local SDK digest. Business scenarios in the table are acceptance work for their respective batches.
