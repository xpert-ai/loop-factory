# Fixed-revision code review

[中文](../zh-CN/review.md) · [English](../en/review.md) · [Index](index.md)

Reviewed on 2026-12-09. Acceptance statements refer to existing records; this documentation review did not rerun business acceptance.

## Local Git review

A project administrator configures independent correctness, security and verification assistants. Users import fixed base/head SHAs, a diff, source files and an immutable digest through `code-review.local-git@1.0.0`. Pipeline runs correctness and security reviews in parallel, aggregates findings, performs independent verification and routes to rework or human confirmation according to blocking priorities.

Review roles only read fixed source; they do not run repository scripts. Local review neither accesses nor comments on GitHub. When external CI is unnecessary it records `not_required`, not a passing test result. Changed source requires a new snapshot; reports retain their revision, round and execution identity.

The workbench shows final verified findings and native execution links. `reviewed` means a verification conclusion exists; archival still requires an authorized user. Unavailable authorized evidence is shown as unavailable, never replaced with a candidate report or another round's report.

## GitHub PR review

The existing `code-review.pull-request@1.0.0` and light templates implement fixed-PR review, independent roles, CI/policies and controlled commenting. Publication requires human confirmation or an explicit repository policy. New HEADs cannot reuse old conclusions. Independent reviewers in the [standard templates](sop-authoring.md) use file stages and have no automatic connection to this commenting flow.

## Validation scope

A real local defect sample completed all three review roles, finding consolidation, rework routing and final-report retrieval. Human archival, full review-workbench browser interaction, real access revocation and the GitHub commenting loop remain unverified. Automation and persistence tests do not replace real remote-write acceptance.

## Source and acceptance evidence

- [Review templates](../../../packages/code-review/src/templates.ts)
- [Local source](../../../packages/code-review/src/local-git.ts)
- [Publication](../../../packages/code-review/src/publication.ts)
- [Detailed behavior and acceptance](../../../docs/product-design/features/review-local.md)
- [Automation](../../../packages/code-review/docs/automation.mdx)
