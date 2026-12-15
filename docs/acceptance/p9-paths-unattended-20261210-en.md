# Path and context corrections: unattended Coding SOP acceptance

> Historical snapshot. See the [handoff](../development/handoff.md) for the current baseline and remaining checks.

[中文](p9-paths-unattended-20261210.md) · [Previous assisted acceptance](p9-delivery-20261210-en.md)

On 2026-12-10 the user requested corrected path guidance and unattended end-to-end acceptance. Each trial uses a new Project and conversation with one initial business request and a frozen deployed candidate. During execution the operator only observes and captures evidence: no follow-up guidance, file edits, role configuration, dispatch, acceptance decisions or service restart. Fixes and deployments between trials are recorded separately.

**Final result: the seventh trial passed unattended end-to-end acceptance.** All six prior failures and their evidence remain. Fixes between trials are not counted as autonomous behavior within the successful trial.

## First trial: workflow completed, acceptance failed

The general Assistant authored and published `p9-unattended-intervals-20261210` v1.0.0. Initial declaration validation passed. It corrected one `PIPELINE_CONTRIBUTION_NOT_FOUND` configuration error itself. Its only Pipeline completed; two Codex executions delivered seven and three Artifacts. Twenty original and nine independent tests passed, with successful offline package installation.

The trial nevertheless failed acceptance:

- Both stages were bound to general Assistant instance 9 instead of the requested file coordinator instance 7. An early inference from stage behavior was insufficient; final target/caller identity checks exposed the deviation.
- The candidate was written to the Project root. The requested candidate directory and planned implementation handoff were absent. Verification located and hash-checked the original Invocation files and documented the missing planned directory.
- Prompt corrections alone did not preserve context through delegation. The start context omitted the candidate directory, and the child task reduced paths to working directory.

All first-trial records and ten immutable files remain in private local `p9-paths-unattended-20261210/` storage. Passing business tests and Pipeline completion were not treated as successful path/role acceptance.

## Corrections

1. Distinguish planned Project outputs, confirmed inputs and Invocation delivery paths. The Runtime supplies actual roots; Artifact export does not populate planned Project paths.
2. Retain business context, output paths and prior accepted evidence in the file-stage summary description. Child dispatch includes that original context under the same scope and pinned parent specification digest. Original request snapshots and replay semantics remain; ordinary summaries are unchanged. No scheduler, storage model or fixed tool sequence was added.
3. General template 9 / manifest 9.0.0 explicitly preserves the complete brief, candidate directory and assigned roles and checks returned bindings before startup. The file coordinator template is 6 / manifest 6.0.0.

## Automated validation

Initial path checks: 13 passed. Runtime: 53; entry: 32; coordinator template: 2 passed. After context propagation changes, stage adapters and summary persistence: 28 passed; PostgreSQL: 135 passed, one skipped. Cases cover omitted child paths retaining original constraints, unchanged replay content and unchanged ordinary summaries. Ordered LoopFactory builds passed.

## Second trial: paths and roles passed, business acceptance failed

`p9-context-intervals-20261210` used general instance 10 and stage instance 7. All 269 frozen changed files remained unchanged. One publication and one startup produced two Codex executions, ten Artifacts, two formally accepted summaries and an automatic completed notification in the original conversation. All 17 Project copies (seven candidate files and ten stage outputs) matched accepted hashes and sizes. The general Assistant neither dispatched business children nor accepted them; there were zero operator follow-up messages.

The trial still failed: both implementation and verification interpreted adjacent integers as shared endpoints only, leaving `[[1,3],[4,8]]` unmerged. Their own tests passed, but the unchanged external offline suite had 26 passes and eight failures. Original files, incorrect expectations and formal acceptance records were retained. Formal acceptance does not prove business correctness. The next trial clarified integer adjacency with explicit input/output examples in its only initial request, without changing second-trial files.

## Third trial: incorrect reader selection blocked coordination

`p9-precise-intervals-20261210` reused the same deployed candidate. Its startup context, child task and inherited context included the requested directory and explicit adjacency examples. Its only Codex execution exported seven files. On continuation the stage Assistant repeatedly queried `parsed_file_list` and used incorrect identities for Pipeline presentation, exhausting the existing recursion limit of 80. SandboxFile was present in the published Assistant; it did not select the Project file reader. The operation failed, verification never began and the summary remained unaccepted. The general Assistant's repeated attempts to accept on behalf of the stage were denied by authorization, and it ultimately reported the blocker. Failed state and files were retained without manual acceptance, cancellation or replay. A subsequent offline check passed 46 tests (13 original and 33 fixed acceptance cases), and all four tarball files matched exported versions. Correct business code did not substitute for end-to-end acceptance.

After the trial ended, guidance was clarified: read Artifact references with `project_get_task`, and located Project copies with `sandbox_read_file` and related file tools. Parsed attachments and accepted-result presentation do not read arbitrary Artifact content. Lifecycle errors do not transfer stage acceptance authority to the general Assistant. Recursion limits and authorization remain unchanged. Platform 28, entry 32 and stage-template two tests passed again, as did ordered builds and type checks.

## Fourth trial: Project type and binding confusion prevented startup

`p9-readers-intervals-20261210` was published with the wrong applicationKey. Configuration used the component key instead of the catalog contributionKey, and startup used a resource binding. Both configuration attempts and all startup attempts were rejected; no Pipeline or Coding execution was created. The Assistant ultimately reported the type mismatch. The failed trial was retained without substituting another available template.

The catalog tool was then confirmed not to return the current Project type directly. Authoring tools now return projectId/applicationKey/projectTypeKey from the existing Project and Assistant authorization check alongside catalog and capability results. Descriptions distinguish available templates, resource bindings and saved Project bindings. Shared SDK, storage, scheduling and authorization models are unchanged. General template 8 reads these identities from actual catalog fields. Tool and real PostgreSQL publication tests passed 25 cases with one skipped; ordered builds, type checks and 32 entry tests passed.

## Fifth trial: child accepted, stage summary unaccepted

`p9-identities-intervals-20261210` validated, published, configured and started successfully on each first attempt. The catalog returned the correct Project type. After Codex exported seven files, the stage Assistant used Project directory and file tools to read tests, source and the implementation report, but accepted only its implementation child before declaring the stage complete. The summary remained todo, so the platform blocked the operation with `ASSISTANT_OUTPUT_NOT_SUBMITTED`. Repeated general-Assistant acceptance attempts were denied, and its continuation ultimately failed. No operator supplied the missing summary decision. A subsequent offline check passed 47 tests (14 original and 33 fixed acceptance cases), which did not substitute for complete stage acceptance.

The completion contract now explicitly requires a formal decision targeting the original summary. Its own decisionOptions reference the eligible child execution; summary acceptance atomically accepts that child. Platform `project-tasks` also accepts optional `tools` configuration: omission preserves all tools; the general Assistant selects only startup and read-only queries, while the file-stage Assistant retains full task tools. Tool selection grants no new authorization, makes no business decision and does not change existing access checks. Tool filtering, authorization and stage adapter tests passed 51 cases; entry 32, stage-template two, ordered builds and type checks also passed.

## Sixth trial: completed workflow, missing candidate directory

`p9-summary-intervals-20261210` used general template 9 and stage template 5 (instances 13 / 9). Publication, configuration and startup succeeded on their first attempts without tool errors. Two Codex executions delivered ten Artifacts; both summaries were accepted and the general Assistant automatically received completed. All 271 frozen changed files remained unchanged, with no operator follow-up messages or business actions.

Strict path checks nevertheless failed. The requested candidate directory was absent; implementation created only stage and Invocation copies. Verification explicitly reported the missing candidate but passed tests against other copies and declared success. Stage acceptance did not catch this unmet business requirement. The trial remains failed. Subsequent offline tests passed 41 cases (eight original and 33 fixed acceptance cases), and all four package files matched accepted versions; neither establishes path acceptance.

Only Runtime and file-coordinator guidance was then clarified: candidate, stage and Invocation locations are cumulative requirements, not substitutes. Implementation checks their paths, sizes and hashes; the stage inspects candidate and stage files with Project tools before acceptance. Verification must report missing required locations as unmet requirements. Platform acceptance logic, models, recursion limits and authorization remain unchanged. The stage template is now 6. Runtime 53 and stage-template two tests passed, along with ordered builds and full type checks.

## Seventh trial: unattended end-to-end acceptance passed

`p9-copies-intervals-20261210` v1.0.0 used general template 9 and stage template 6 (published instances 13 / 10). One initial request was followed by zero operator messages, dispatches, acceptances or file repairs. The general Assistant authored the declaration, corrected its component entry after one validation failure, and published, configured and started it once. It neither dispatched nor accepted business children. Both stage targets and Codex callers matched the requested file coordinator.

| Check | Observed result |
| --- | --- |
| Real executions | Two independent Codex invocations, both succeeded and settled with completed exports |
| Formal acceptance | Both implement / verify summaries done / accept, with their selected children completed |
| Pipeline and delivery | The only run and round completed / accepted; the general Assistant resumed automatically in the original conversation and reported completion |
| Immutable outputs | Seven implementation and three verification Artifacts, one version each; downloaded bytes matched version headers, hashes and sizes |
| Paths | Seven requested candidate files and ten stage files existed; all 17 copies matched accepted versions |
| Business checks | A network-disabled, read-only, non-root container passed 17 original and 33 fixed external acceptance cases |
| npm package | All four original tarball files matched Artifacts; installation with an empty cache and no network succeeded with zero dependencies; the unchanged 33 external cases passed against installed bytes |
| Independent verification | Reran 17 original tests; 12 valid, 18 invalid and 21,952 enumerated interval triples passed against source and the installed entry; the delivered script also passed an additional offline run |
| Environment and autonomy | All 271 frozen changed files and 11 reference files remained unchanged; models, environments and published graphs were preserved; both accounts were ready and unoccupied, with no active Agent executions or pending Operations |

Verification checked all seven files in the candidate, implementation-stage and original Invocation directories before and after tests without changing the candidate. TAP timing differences were reported accurately; output matched after removing timing lines. Implementation corrected a bracket error in a test fixture, and verification replaced an unsupported file-descriptor comparison with ordinary temporary files. These corrections occurred within the original executions, without another Coding invocation or operator guidance.

After completion, cached projections for both native `xpert-task` invocations still read unknown. The Pipeline and original-conversation reply had already completed before the final read-only inspection. Existing GET inspection synchronized both to succeeded / settled, without replay, acceptance or workflow advancement. Before/after evidence is retained; this post-completion refresh is not counted as part of autonomous execution.

Final platform tool/stage tests passed 51 cases; Runtime 53, stage-template two and entry 32 passed. Ordered LoopFactory builds, full type checks and platform API build/schema apply/verify passed. Earlier real PostgreSQL tests passed 135 and publication integration passed 25, each with one optional skip (process interruption/Redis restart and legacy database upgrade); skips are not passes. Desktop validation was not rerun for this task.

Private local `p9-copies-unattended-20261210/` retains `evaluation.json`, `autonomy-proof.json`, `project-path-proof.json`, `final-audit.json`, all immutable files, original execution records, offline logs and publication/build receipts. Source bases are LoopFactory `c4d28889f71f` and platform worktree `3d15ec60e8be`, including the uncommitted changes recorded in the snapshot. Acceptance covers this local new declarative Coding SOP. Independent Codex execution is not execution-review protocol certification or proof that every SOP can run unattended.

Machine identities, transcripts, files and source snapshots remain in private local acceptance storage. No Git push, npm publication or production deployment was performed.
