# Remaining implementation and acceptance work

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

> Real Coding acceptance: the new SOP published and started, and implementation plus 43 package checks passed, but standard Artifact delivery and stage collection failed before verification ran; see [evidence](../acceptance/p9-coding-sop-20261209-en.md). Prioritize that integration. Migrating existing SOP definitions is optional.

> December 9 update: platform steps 1–7 and coordinating Assistant tool wiring are implemented; see [integration acceptance](../acceptance/p9-step7-20261209-en.md). Migrating existing Coding SOPs to file packages, generalizing domain subject creation and fixed-template entry points, and full Coding scenario acceptance remain separate follow-ups. The business plans below remain in force.

> The requested direction now emphasizes declarative SOPs, a unified built-in catalog and Assistant-led planning. Xpert Platform provides generic tools; LoopFactory configures them on its coordinating Assistant with Coding guidance and templates, and supplies domain execution capabilities. This page retains the earlier analysis and inventory. Follow the [declarative proposal](2026-12-09-declarative-sop-authoring-en.md) for the revised sequence. Concrete platform additions still require review.

2026-12-09 · [中文](2026-12-09-remaining-work.md) · [Current features](../features/en/index.md)

This updates current status while preserving original plans and approvals. Priorities remain for the next discussion. This review does not implement features, publish artifacts or change the running environment.

## Unimplemented plans

| Plan | Current gap | Acceptance target to discuss |
| --- | --- | --- |
| Generic file-based feature-pr | Catalog `refs: []`; no pipeline | Requirements → fixed candidate → independent verification/review → authorized PR creation/update → CI/receipt; no default merge |
| bugfix SOP | No dedicated SOP | Failure reproduction and before/after regression evidence |
| frontend SOP | No dedicated SOP | Accessible preview, interaction/visual/accessibility checks and human preview gate |
| design SOP | No dedicated SOP | Design, independent review and human freeze without implicit coding |
| release SOP | No generic file SOP; existing Software Delivery release code is separate | Exact candidate, explicit target authorization, installation checks and receipt |
| Claude Runtime | No complete CLI/auth implementation and acceptance | Reuse account/extension contracts; verify execution, recovery and authentication |
| Personal Runner / Native (M6/P4) | Deferred | Concrete use case, identity, authorization, recovery and file boundaries |
| External adapters (E1) | Synthetic extension verified; specific Pro Docker/Cloud Computer adapters not delivered | Independent plugins retaining original credential sources without core product branches |
| P2 formal-acceptance bridge, P3 direct Runtime dispatch | Conditional proposals | Demonstrate a public-interface gap before proposing concrete platform scope |

References: [overall plan](2026-12-07-loopfactory-plan.md), [platform boundaries](platform-change-review.md), [external adapters](pro-docker-cloud-computer-compatibility.md).

## Implemented capabilities awaiting further acceptance

| Area | Remaining evidence |
| --- | --- |
| Code Review | Local human archival, full workbench interaction, real GitHub PR/CI/confirmation/comment loop, new-HEAD invalidation, no duplicate publication after lost receipts |
| Runtime/accounts | Runner loss, lease races, real credential rotation/signout, full cross-user/tenant and revocation matrix |
| File delivery | Full runtime matrix for missing/modified files, stale evidence, duplicate callbacks, concurrent Cases and exhausted budgets; automated coverage is not real acceptance |
| Existing delivery modules | Independent acceptance and PR/CI/merge/release in the current single-plugin environment; package-local success does not establish this |
| Reproducible deployment | Full business run on a clean pinned image, host dependency identity and installation stability |
| P8 | Actual browser file saving, native Desktop click-through and real consumer-failure/revocation/thread-state scenarios beyond automated coverage |

## Engineering and release verification

Single-plugin assembly, current schema initialization, release tooling, dedicated PostgreSQL tests and isolated mainline regression already have implementation/records. Do not relabel them as unimplemented. Root dependencies include SDK 3.41.0, but the public plugin's development dependency still references a local SDK archive; the root version does not prove all required public capabilities exist.

Remote CI, the minimum compatible public SDK peer range, npm trusted publisher, version-PR permissions and first publication require separate verification. This audit did not access remote services; old failure logs are historical evidence, not a claim that today's remote runs fail. Later records already document switching business services to integration/P8 worktrees, superseding the early pending-switch item.

The follow-up analysis sets out proposed batches, dependencies, current CI evidence and first-batch acceptance criteria. [Implementation sequence](2026-12-09-implementation-sequence-en.md)
