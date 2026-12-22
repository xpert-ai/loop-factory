# Fixed-revision code review

[中文](../zh-CN/review.md) · [English](../en/review.md) · [Index](index.md)

Updated on 2026-12-14.

## Local Git review

A project administrator configures independent correctness, security and verification assistants. Users import fixed base/head SHAs, a diff, source files and an immutable digest through `code-review.local-git@1.2.0`. Pipeline runs correctness and security reviews in parallel, aggregates findings, performs independent verification and routes to rework or human confirmation according to blocking priorities.

Review roles only read fixed source; they do not run repository scripts. Local review neither accesses nor comments on GitHub. When external CI is unnecessary it records `not_required`, not a passing test result. Changed source requires a new snapshot; reports retain their revision, round and execution identity.

The workbench shows final verified findings and native execution links. `reviewed` means a verification conclusion exists; archival still requires an authorized user. Unavailable authorized evidence is shown as unavailable, never replaced with a candidate report or another round's report.

Before saving a local review, the system checks the current snapshot, pipeline round and independently verified report. It also checks that the person who approved the report can still manage the project. A different round or report requires a new approval even when the HEAD is unchanged.

The archive and its receipt are saved in one transaction. If a request repeats or its response is lost, the same operation can retrieve the receipt with the original approval and report references. The review revision increases only once. The workbench hides cached summaries and findings when the current report lacks valid evidence.

## Reading local reports in the workbench

Search by repository, title or commit SHA. Short SHAs distinguish snapshots of the same repository. “Pipeline review” indicates that the project pipeline manages the review. “Verified report” means the workbench retrieved the final report for that snapshot. A standalone archive still requires human confirmation.

To read a pipeline review shared through a project, you need edit access to that project and the project must be active. If you move from editor to member, you can still see the pipeline graph. After you refresh the workbench, the report and its summary disappear from the list, search results and history. The original report link stops working until you regain edit access.

Reviews embedded in file delivery retain their original snapshot and round. The workbench labels superseded results “Historical report”. Select “Open review pipeline” to go to the verification node in that round, or select a finding’s file location to inspect the corresponding change.

Local snapshots contain no GitHub checks. An empty findings list does not establish that CI or delivery succeeded.

## GitHub PR review

The existing `code-review.pull-request@1.2.0` and light templates implement fixed-PR review, independent roles, CI/policies and controlled commenting. Publication requires human confirmation or an explicit repository policy. New HEADs cannot reuse old conclusions. Independent reviewers in the [standard templates](sop-authoring.md) use file stages and have no automatic connection to this commenting flow.

## Validation scope

A local defect sample completed all three review roles, finding consolidation, rework routing and final-report retrieval. Browser checks covered search, reports, finding locations and navigation to current and historical rounds for embedded file reviews.

A separate isolated run with a simulated model and a test administrator verified restart while awaiting approval, stale revision rejection, archive confirmation and receipt reuse on retry. Two local test accounts also verified report access after a role downgrade, restoration of edit access and removal from the project. Model judgment and live GitHub commenting require separate verification.

## Related source

- [Review templates](../../../packages/code-review/src/templates.ts)
- [Local source](../../../packages/code-review/src/local-git.ts)
- [Publication](../../../packages/code-review/src/publication.ts)
- [Review workbench](../../../packages/code-review/src/workbench.ts)
- [Automation](../../../packages/code-review/docs/automation.mdx)
