# Coding SOP delivery and end-to-end acceptance

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

[中文](p9-delivery-20261210.md) · [Approved six steps](../plans/2026-12-10-coding-sop-delivery-en.md) · [Previous unsuccessful acceptance](p9-coding-sop-20261209-en.md)

On 2026-12-10, the six-step supplement was implemented directly in LoopFactory and in the independent Xpert `pipeline-authoring` worktree based on `3d15ec60e8be`. Validation uses paired local contracts/SDK builds. The worktree also contains earlier uncommitted P9 steps 1–7. No commit, push, npm publication or production deployment was performed.

## Implementation and local deployment

Runtime discovery describes file/report/recovery support. Codex uses public sandbox and Artifact APIs to commit immutable selected files and return standard export/artifact receipts. Collection failure preserves the execution outcome. The existing recovery endpoint supports passive Provider rereading under the original provider, scope, selection, authorization and revision; the Runner branch remains and recovery never starts Coding.

File-stage summaries persist required files and review requirements. Acceptance validates immutable versions and scope before recording a decision. Ordinary tasks and historical decisions retain their semantics; generic editing cannot remove host requirements. Pipeline collection diagnostics preserve concrete errors separately from known execution success. Authorized native Task inspection can reconcile the same Invocation projection without replay.

The general template is 4 / manifest 4.0.0, with installed version 7→8. The file coordinator is 2 / manifest 2.0.0, with installed version 5→6. The general Assistant retains 320 steps and seven middleware providers; the coordinator retains 80 steps and gains SandboxFile. Models, environments and pre-upgrade accounts were verified unchanged. The coordinator's obsolete source identity was rejected by template synchronization, then corrected through public draft editing before synchronization/publication. No compatibility alias or direct database repair was introduced.

Official local startup completed build, schema application/verification and serve. The nullable JSONB task requirement column uses an idempotent migration; existing business data was retained.

## Failures retained during acceptance

This is an assisted acceptance exercise, not an unassisted first-attempt success:

1. Real execution exposed a wiring error: required files were passed to `Array.map` instead of the summary creation command. The call was corrected and adapter/persistence/replay tests added. Existing summaries were not patched in the database.
2. The general Assistant initially bound itself to stage roles and repeatedly attempted to dispatch a summary. It also started a second same-version run following cancellation. Both native runs were stopped through normal controls before any Codex invocation. Their final native projections are cancelled. Role, child-task and cancellation authorization guidance was then made explicit.
3. During v1.1.0 editing, the Assistant left native pipeline/form references at v1.0.0. Validation correctly rejected the mismatch. It then dispatched one standalone Coding task outside the SOP. That task succeeded and delivered seven Artifacts, but is excluded from SOP acceptance. After diagnostic guidance, the Assistant edited all declarations/instructions, validated, published and configured the corrected resource itself.
4. The standalone task exposed an ownership mismatch at formal acceptance: the plugin created project-owned Artifacts, while the established task evidence contract requires the execution owner's Artifacts. The plugin now preserves that owner and project scope. PostgreSQL tests verify that owner-matching delivery is accepted and project-owned/other-user delivery remains rejected. No platform authorization was weakened; the earlier evidence and unaccepted task remain.

The acceptance operator supplied diagnostics and role constraints, not DSL or business implementation. The corrected SOP uses a candidate directory separate from the standalone task.

## Automated validation

| Layer | Final result and limits |
| --- | --- |
| Shared contracts | 3 suites, 35 passed |
| File acceptance, decisions, collection and stage adapters | 4 suites, 77 passed; summary wiring/persistence follow-up: 2 suites, 26 passed, with partial overlap |
| Provider/Runner recovery and task PostgreSQL | Recovery/database combination: 155 passed, 1 skipped; final task PostgreSQL after ownership cases: 133 passed, 1 skipped |
| Native Invocation / Assistant Task | 2 suites, 51 passed |
| Platform tools and task protection | 4 suites, 85 passed |
| Declaration publication, task graph and PostgreSQL | 3 suites, 144 passed, 1 skipped; overlaps some task cases above |
| LoopFactory | Runtime 52, Coding Project 160, entry 32 passed; other suites: 12 / 101 / 113 passed. Code Review's 28 separately provisioned database cases were skipped |
| Complete isolated Desktop validation | Installation contracts: 3 passed. Complete suite: 714 passed, 26 skipped; typecheck and build passed |
| Builds | API dependency closure and official build/migrations; ordered LoopFactory build, typecheck and archive verification passed |

Fault coverage includes lost Artifact commit responses, new Provider/Runtime instances, changed source bytes, missing/bounded/duplicate files, invalid fixed selections/revisions, revoked access, changed providers, no Coding replay during recovery, rejected acceptance without writes, historical decision replay and collection failures retaining execution success. Automated fault injection does not claim a forced server shutdown during the real Coding run.

## Real workflow result

**All six steps are complete, and the corrected real Coding SOP passed end-to-end acceptance.** The final audit at 01:15 Asia/Shanghai on 2026-12-10 confirmed a `completed` run and round, completed `implement → verify → accepted` nodes, and two `accepted` execution operations. Durable events resumed the original conversation, where the general Assistant reported completion.

The general Assistant edited `sops/coding-intervals` and published component `coding` v1.1.0 of `p9-coding-intervals-20261210`. Its declaration digest is `39101af9e12a43449be645f31ba9fe652b23c6ed454adf6302a4a5dcda09161f`; the pinned resource version is `e7d03e9f39bbd1f9f4fdd570c8486a2ae4effe153e4a1bcaaeb48a9fbf3c3413`. It composes installed generic file-stage capabilities without new host business scheduling code or migration of existing Coding SOPs.

| Check | Observed result |
| --- | --- |
| Business task | Zero-dependency ESM package `loopfactory-interval-normalizer@1.0.0`: validate safe-integer closed intervals, sort and merge overlap/adjacency, preserve input, throw `TypeError` for invalid input |
| Implementation | First stage Codex Invocation `succeeded` / `settled`, standard export completed; summary `done`, with formal acceptance of seven immutable Artifacts |
| Independent verification | Pipeline automatically started a second stage Codex Invocation, also `succeeded` / `settled`; summary `done`, with formal acceptance of three Artifacts: report, independent tests and log |
| Native coordination | Both stage `xpert-task` Invocations `succeeded` / `settled`; no execution replay to repair projections |
| Immutable delivery | Ten files downloaded through authorized fixed-version content endpoints; response versions and SHA-256 values verified, with one version per Artifact |
| Retained history | Two earlier misconfigured runs remain `cancelled`; the standalone Coding task remains unaccepted and excluded. The previous day's failure record remains intact |
| Final environment | Eleven reference files unchanged; six candidate text files match accepted hashes; models, environments and published Assistant graphs unchanged; two accounts ready and unoccupied; no active executions or pending operations |

Implementation delivered `implementation-report.md`, `index.js`, `package.json`, `README.md`, `test.js`, `test-output.log` and the original `.tgz`. Verification delivered `verification-report.md`, `independent-test.js` and `verification-output.log`.

The original npm archive is 1037 bytes, SHA-256 `94d8d30969e3c3295de3245c64f7c0396ffd76c52ff551b551578f6a3d9752f9`. Its three regular files exactly match the accepted source, manifest and README.

- Implementation Codex: 39 tests passed, followed by `npm pack` and an offline installation check.
- SOP verification Codex: reran all 39 original tests; ran 12 additional tests against both the source and the offline-installed original package, passing both rounds. These include 500 seeded property cases, safe-integer boundaries, invalid inputs and frozen inputs. All seven candidate and handoff files matched accepted hashes and sizes before and after verification. Repacking reproduced the original archive byte for byte.
- Additional operator check: downloaded the immutable archive, verified extracted bytes and ran the delivered 39 tests plus 33 separate tests in an offline, read-only, unprivileged Node 20.20.2 container. All 72 passed without skips. This check supplements the SOP verifier; overlapping tests are not added together as unique coverage.

## Acceptance limits

This is a successful workflow after diagnostics, code fixes and role guidance. It does not establish unassisted first-attempt success for arbitrary tasks. The stage-relative project path supplied to verification was not visible in the Coding workspace. The verifier documented the discrepancy, matched workspace and prior-Invocation handoff files against accepted hashes, and tested temporary copies. Cross-workspace path guidance can still improve; tested bytes matched accepted evidence in this run.

Both stages explicitly set `requireExecutionReview=false`. This proves independent Codex tests, standard Artifact delivery and formal platform acceptance, not execution-review protocol certification. No power loss or forced server termination was injected during the real run; recovery faults were covered by the automated tests above. This remains local paired-SDK/plugin preview validation, not a public SDK, npm or production release.

Test logs, identities, conversations, artifacts and receipts are kept outside version control.
