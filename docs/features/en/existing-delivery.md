# Existing delivery modules and implementation limits

[中文](../zh-CN/existing-delivery.md) · [English](../en/existing-delivery.md) · [Index](index.md)

Coding Project acceptance and Software Delivery recovery were reviewed on 2026-12-14. The business acceptance statements below refer to existing records. Live PRs, CI, merges and releases still require separate verification.

## Xpert plugin development

Select **Xpert插件开发** (`loopfactory.xpert-plugin@1.0.0`) in the coding workbench. The local package workbench starts `file_delivery_start` with `workflow=plugin`. Implementation, independent execution verification, correctness review, security review, review verification and local delivery reuse file handoffs. Supply sources, tests and exactly one installable plugin TGZ. The platform reads the package name and version from that archive, stores it as a project artifact and checks its digest by reading the version back before sealing the installation request.

- By default, only new plugins can be installed. Allow replacement for upgrades and opt into restart when needed. A manager approves the exact package. Installation on the current host requires separate authorization. Check the receipt and loaded version, then exercise the Middleware through a published Assistant with that capability. Check the tool, arguments, results and persistence. Confirm the real test or request rework at the gate. Loading alone cannot establish acceptance.
- For local delivery only, select local mode and leave both channels off. The pipeline skips installation and host testing and continues to ZIP and individual file delivery. General local packages retain their separate `loopfactory.package-local@1.1.0` workflow.
- Git and npm are independently optional and off by default. Unselected routes skip. Each requested channel requires host acceptance and separate approval. A missing grant, a changed destination or a private npm package blocks publication. Inspect remote receipts when the result is uncertain.

### Publication failure and recovery

Missing sources, an unreadable archive or an explicit rejection of a write (such as HTTP 403) leaves a failed node with a reason. Once resolved, a new attempt is subject to platform permissions and retry limits. A write timeout, server error, failed readback or mismatched receipt leaves the result unknown. Check the remote branch or package version and integrity first. Inspecting the same operation only reads its recorded outcome and never publishes again.

### Optional publication settings

The host administrator may set `LOOPFACTORY_RELEASE_CONFIG` to the absolute path of a protected JSON file on the host. The file must disallow group and world writes. Each array entry has `tenantId`, `organizationId`, `projectId`, `packageName`, `channel` (`git` or `npm`) and `tokenVariable`. Keep credentials in the host environment. Reference only a `LOOPFACTORY_RELEASE_*_TOKEN` variable name. Each project, package and channel needs a unique matching destination.

Git also requires `repository`, an authorized GitHub HTTPS URL. It creates a new snapshot branch from the reviewed sources and tests and leaves the default branch unchanged. npm uploads the pinned TGZ as a public package to the official registry and checks integrity by reading the version back. Keep tokens out of project files, requirements and chats.

## External CLI delivery and historical records

External CLI targets retain `coding_project.delivery@1.0.0`. New requests can no longer start `coding_project.delivery@1.1.0` or `coding_project.local@1.0.0`. Existing runs, binding snapshots and receipts remain available. Select Xpert plugin development for new local and host requests. The following sections describe the original deliveries.

Each stage requires a formal Xpert acceptance decision and an independent execution review. The plugin reads the decision again before sealing the result and checks it when collecting stage output. New receipts bind the task revision, decision, stage conversation, review execution, report digest and all artifact versions. Older receipts keep their original references and are checked against the fields they recorded. Revocation or a mismatch blocks stage completion. Authorized readers can still inspect the historical receipt. The coordinator evaluates the substance of the review.

When releasing an accepted task, preparation must preserve its package bytes. A development manifest on the original task also pins the package name and version. Older tasks without that manifest require an original package with the same filename and digest. Explicit rework allows a new candidate subject to fresh review and approval.

Local delivery ends at local acceptance. A release requires human approval of the candidate by a project owner or manager. A current-instance installation receipt must match both the approval and the package request. Git delivery checks the development and deployment decisions again before writing.

## Software Delivery

The current catalog references `software_delivery.delivery@1.3.0`. The module implements requirement assessment and human gates, development tasks and fixed-PR self-test receipts, independent source review, CI/branch-protection checks, merge and exact-commit release evidence, deployed-version checks and result views. Gitea integration, repository configuration and original-receipt recovery code exist.

Review conclusions, self-tests, CI, merge and deployed versions are separate evidence. A changed candidate SHA requires fresh review. Unknown remote outcomes are read back before further action; technical retries are not new business rounds. Actual writes remain subject to the relevant authorization and governance policies.

Recovery checks the assigned developer and reviewer and verifies the digest of each recorded attempt in the round. The review must match the PR number, head and base. After posting approval, the module reads the forge to confirm an active approval from the independent account for that commit. It selects the highest status ID for the required check across pages and verifies the producer. Before merging it rechecks branch protection, CI, approval and the live PR. The forge must enforce branch protection during the interval between the last read and the write.

Inspecting approval or merge outcomes issues only remote reads. If approval is missing or the PR is still open, the operation returns `unknown` with its original receipt key. An observed merge supplies the merge commit directly. Release status and the running version must refer to that commit. Each preceding receipt must also match the expected stage, PR and reviewed head.

## Claim boundaries

These are existing source capabilities and inherited scenario modules, not proof of a complete PR→CI→merge→release acceptance in the single-plugin/NsJail environment. Module READMEs retain pre-extraction versions and Computer deployment descriptions as historical references; use the current catalog source and these documents for the unified entry.

The [declarative bundle](sop-authoring.md) uses platform file stages and human approval. The design workflow ends with a frozen document set. Frontend delivery requires a verifiable temporary preview, real browser checks and human preview approval. Remote delivery remains unverified for feature-pr, bugfix and frontend. The release template requires approval for an exact package and external target, followed by independent verification. Actual installation remains unverified. For current-host installation, select Xpert plugin development.

## Source and acceptance evidence

- [Current template references](../../../packages/loopfactory/src/catalog.ts)
- [Coding delivery](../../../packages/coding-project/src/delivery.service.ts)
- [Software pipeline](../../../packages/software-delivery/src/pipeline.ts)
- [Software runtime](../../../packages/software-delivery/src/runtime.ts)
- [Forge integration](../../../packages/software-delivery/src/forge.ts)
- [Detailed module behavior](../../../packages/software-delivery/docs/delivery.md)
