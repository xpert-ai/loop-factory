# Existing delivery modules and implementation limits

[中文](../zh-CN/existing-delivery.md) · [English](../en/existing-delivery.md) · [Index](index.md)

Coding Project acceptance and Software Delivery recovery were reviewed on 2026-12-14. The business acceptance statements below refer to existing records. Live PRs, CI, merges and releases still require separate verification.

## Coding Project

Existing `coding_project.delivery@1.0.0`, `@1.1.0` and `coding_project.local@1.0.0` templates contain implementation tasks, independent execution review, formal acceptance and governed delivery logic. They require authorized runtimes supporting those semantics; a passing local-package report cannot replace those prerequisites.

Each stage requires a formal Xpert acceptance decision and an independent execution review. The plugin reads the decision again before sealing the result and checks it when collecting stage output. New receipts bind the task revision, decision, stage conversation, review execution, report digest and all artifact versions. Older receipts keep their original references and are checked against the fields they recorded. Revocation or a mismatch blocks stage completion. Authorized readers can still inspect the historical receipt. The coordinator evaluates the substance of the review.

When releasing an accepted task, preparation must preserve its package bytes. A development manifest on the original task also pins the package name and version. Older tasks without that manifest require an original package with the same filename and digest. Explicit rework allows a new candidate subject to fresh review and approval.

Local delivery ends at local acceptance. A release requires human approval of the candidate by a project owner or manager. A current-instance installation receipt must match both the approval and the package request. Git delivery checks the development and deployment decisions again before writing.

## Software Delivery

The current catalog references `software_delivery.delivery@1.2.0`. The module implements requirement assessment and human gates, development tasks and fixed-PR self-test receipts, independent source review, CI/branch-protection checks, merge and exact-commit release evidence, deployed-version checks and result views. Gitea integration, repository configuration and original-receipt recovery code exist.

Review conclusions, self-tests, CI, merge and deployed versions are separate evidence. A changed candidate SHA requires fresh review. Unknown remote outcomes are read back before further action; technical retries are not new business rounds. Actual writes remain subject to the relevant authorization and governance policies.

Recovery checks the assigned developer and reviewer and verifies the digest of each recorded attempt in the round. The review must match the PR number, head and base. After posting approval, the module reads the forge to confirm an active approval from the independent account for that commit. It selects the highest status ID for the required check across pages and verifies the producer. Before merging it rechecks branch protection, CI, approval and the live PR. The forge must enforce branch protection during the interval between the last read and the write.

Inspecting approval or merge outcomes issues only remote reads. If approval is missing or the PR is still open, the operation returns `unknown` with its original receipt key. An observed merge supplies the merge commit directly. Release status and the running version must refer to that commit. Each preceding receipt must also match the expected stage, PR and reviewed head.

## Claim boundaries

These are existing source capabilities and inherited scenario modules, not proof of a complete PR→CI→merge→release acceptance in the single-plugin/NsJail environment. Module READMEs retain pre-extraction versions and Computer deployment descriptions as historical references; use the current catalog source and these documents for the unified entry.

The [declarative bundle](sop-authoring.md) uses platform file stages and human approval. The design workflow ends with a frozen document set. Frontend delivery requires a verifiable temporary preview, real browser checks and human preview approval. Remote delivery remains unverified for feature-pr, bugfix and frontend. The release template requires approval for an exact package and external target, followed by independent verification. Actual installation remains unverified. For current-instance installation, use the existing Coding Project installation node.

## Source and acceptance evidence

- [Current template references](../../../packages/loopfactory/src/catalog.ts)
- [Coding delivery](../../../packages/coding-project/src/delivery.service.ts)
- [Software pipeline](../../../packages/software-delivery/src/pipeline.ts)
- [Software runtime](../../../packages/software-delivery/src/runtime.ts)
- [Forge integration](../../../packages/software-delivery/src/forge.ts)
- [Detailed module behavior](../../../packages/software-delivery/docs/delivery.md)
