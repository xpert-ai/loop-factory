# Existing delivery modules and implementation limits

[中文](../zh-CN/existing-delivery.md) · [English](../en/existing-delivery.md) · [Index](index.md)

Reviewed on 2026-12-09. Acceptance statements refer to existing records; this documentation review did not rerun business acceptance.

## Coding Project

Existing `coding_project.delivery@1.0.0`, `@1.1.0` and `coding_project.local@1.0.0` templates contain implementation tasks, independent execution review, formal acceptance and governed delivery logic. They require authorized runtimes supporting those semantics; a passing local-package report cannot replace those prerequisites.

## Software Delivery

The current catalog references `software_delivery.delivery@1.1.0`. The module implements requirement assessment and human gates, development tasks and fixed-PR self-test receipts, independent source review, CI/branch-protection checks, merge and exact-commit release evidence, deployed-version checks and result views. Gitea integration, repository configuration and original-receipt recovery code exist.

Review conclusions, self-tests, CI, merge and deployed versions are separate evidence. A changed candidate SHA requires fresh review. Unknown remote outcomes are read back before further action; technical retries are not new business rounds. Actual writes remain subject to the relevant authorization and governance policies.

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
