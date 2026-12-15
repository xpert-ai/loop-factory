# SOP authoring and version management

[中文](../zh-CN/sop-authoring.md) · [Feature index](index.md)

The general LoopFactory Assistant can plan SOPs in a selected project, edit workarea files and use Xpert Platform's `pipeline-authoring` tools to validate, publish and configure pipelines. The platform owns declarations, authorization, immutable versions and scheduling. LoopFactory supplies Coding capabilities and planning guidance.

## Template and project identities

An `AgentPipelineTemplate` is the component parsed from an Agent Plugin file package. It contains the portable SOP declaration, the native Pipeline graph declaration, its form, referenced files and content digest. It is published and versioned as a plugin resource.

The native graph in `configuration.template` becomes a Project Pipeline definition. After the project fills the declared Assistant/Runtime slots and parameters, Xpert creates a concrete `ProjectPipelineConfiguration` and a project binding. That binding controls project configuration, authorization, scheduling and execution; it is separate from the published plugin resource.

`AgentPipelineTemplateReference` points to the exact published resource by binding ID, version, package digest, component key and content digest. `configuration.binding.templateRef` is the versioned template identity, while the resource reference and the project binding ID identify different objects. The current API has no separate `ProjectPipelineTemplate` type; use `AgentPipelineTemplate` for the package component and `ProjectPipelineConfiguration` or project binding for the configured project object.

## Workflow

1. Select a Coding project you can manage. Without a project, the Assistant can discover resources; authoring and execution require an explicit project.
2. Describe objectives, inputs, outputs, review requirements and delivery scope. The Assistant discovers actual templates, adapters and available Assistant/Runtime targets, then chooses whether to reuse or author a package.
3. Use Agent Plugins extension version 4 with `pipelineTemplates`. Edit `plugin.json`, the SOP declaration, native pipeline, form and stage instructions in Project Files. Give a custom copy its own package identity.

   SOP titles and descriptions, pipeline titles, lane, stage and node labels, human approval outcome labels and work stage Markdown paths accept legacy strings or locale maps. Maps require `en_US` and allow `zh_Hans` and `zh_Hant`. Each path must point to a file in the package. The parser includes all language files in the content digest. The runtime first looks for the requested language. If Traditional Chinese is missing, a Chinese request tries Simplified Chinese before English. Other unmatched languages fall back to English.

   The package description in `plugin.json` accepts a single string. The form description, Assistant and Runtime slot labels and descriptions, parameter labels and descriptions, and option labels in `form.json` require locale maps with `en_US` and optional `zh_Hans` and `zh_Hant`. Each translation must contain 1 to 200 characters.

   To repair and translate in one turn, combine edits per file. Reference existing stage instructions and add only missing translations. Translate approval outcome labels without adding work instructions for approval gates. Preserve identifiers, ports, outcome codes, delivery filenames and approval rules. After validation, verify each translation and file reference so that language fallback cannot hide missing translations.

   The Skill guides the Assistant to read `stages.*.instructions` from the selected SOP in the validation preview or the source declaration. Translate only the referenced instructions and reuse existing language files. Leave unreferenced documents such as a README or separate approval notes unchanged unless requested. Check that every new translation is referenced by the intended work node.

   For example, the feature-to-PR diagram has seven stages. Six work nodes reference instruction files. Translate the human approval label and outcomes in `pipeline.json`. With no work node referencing the approval note, adding two languages produces twelve stage translations.
4. Publication creates an immutable resource version and durable receipt. Configuration selects that version and declared form values; starting remains a separate action. Query the original request after an uncertain publication outcome instead of duplicating side effects.
5. Open **Plugins → Agent Plugins → Pipeline templates** to inspect sources, versions, dependencies, visible project usage, files and differences. Copy a complete package, validate, publish, inspect receipts or disable its source there.
6. Include historical file versions in the project Pipeline configuration dialog to create a new binding from an older version. Existing runs and evidence keep their original references.

## Standard SOP bundle

The [portable bundle](../../../packages/loopfactory/sops/plugin.json) at version 1.4.0 contains five templates with English, Simplified Chinese and Traditional Chinese declarations, forms and stage instructions. The coordinating Assistant drafted them with generic SOP Tools. Engineers reviewed the files. Xpert parses the declarations and schedules the work.

| Template | Use case | Evidence |
| --- | --- | --- |
| [design@1.0.0](../../../packages/loopfactory/sops/design/README.md) | Agree on a design before implementation | Requirements, proposal, interface contracts, acceptance plan, independent review, approval and a freeze receipt |
| `feature-pr@1.1.0` | Implement a defined requirement | Acceptance cases, a frozen candidate, independent verification and review |
| [bugfix@1.0.0](../../../packages/loopfactory/sops/bugfix/README.md) | Fix a reproducible defect | Baseline failure, diagnosis, minimal fix, independent replay, related regressions and review |
| [frontend@1.0.0](../../../packages/loopfactory/sops/frontend/README.md) | Verify a frontend change in a real browser | Controlled preview of a fixed build, interaction and network results, visual checks, accessibility, regressions and human preview approval |
| [release@1.0.0](../../../packages/loopfactory/sops/release/README.md) | Deliver an accepted package to one external target | Original acceptance, impact assessment, explicit approval, operation receipt and independent live checks |

For bugfix, when reproduction is inconclusive, record `needs_information`, retain diagnostics, ask for details and withhold summary acceptance. Report fields do not route the graph. Independent verification must show that the same test fails for the reported reason on the original baseline and passes on the frozen candidate. Empty suites, skipped cases and inconsistent digests block progress.

Design ends with documentation. The coordinator clarifies the request, the designer drafts a proposal and an independent reviewer checks feasibility, risks and acceptance coverage. After owner or manager approval, the coordinator verifies the decision and original document hashes before issuing a freeze receipt. Rework waits for a new subject. Cancellation ends the run. Revisions require fresh review and approval. A separate development request can reference the frozen version explicitly.

Frontend delivery requires a temporary preview accessible to both verifier and approver, plus a real browser. Setup lists both as unverified. Stop if either capability is missing. The approver opens the reviewed preview and checks the key journeys before authorizing the PR. Recheck preview identity, served build digest, expiry and candidate before writing. Rebuilt or replaced previews require fresh verification, review and approval.

All three PR flows require an owner or manager to approve the exact candidate before PR work. Rework waits for a new subject. Cancellation ends the run. Every required CI check must pass on the approved head before delivery. Declaration validation cannot verify real reproduction, remote permissions or CI outcomes.

Release requires an owner or manager to approve the exact package version and digest, target, replacement and restart permissions. Assign separate operator and verifier Assistants. Check the live target independently. Never repackage the candidate or replay an uncertain operation. Keep failed results and wait for a human unless a configured recovery plan was explicitly approved. Use the existing platform installation node for `current-instance`. File stages grant no host access.

### Import and customization

1. Run `corepack pnpm pack:plugins`. Import `loopfactory-standard-sops-1.4.0.zip` under **Plugins → Agent Plugins**, or publish the complete package from an authorized Project workspace. Native plugin installation does not publish the bundle.
2. Under **Pipeline templates**, select a version and copy the complete package to a new Project directory. All paths are relative to plugin.json. If you rename the package, update `template.key`, `binding.templateRef` and `form.templateRef` for each retained component.
3. Version any change to a published component. The feature-pr and bugfix templates share PR instructions. Frontend has its own preview recheck. All three PR workflows share delivery instructions. Check every affected component version when editing shared files. Validate the entire package and verify that all manifest entries appear in the preview without errors. Existing projects can retain the original feature-pr version.
4. After authorized publication, bind the exact resource separately. Assign independent implementation, verification and review Assistants with real Runtimes. Execution and remote actions each require authorization.

### Earlier published version

Local verification on 2026-12-11 passed 35 entry-package tests, build, type-check and distribution checks. All 11 ZIP files matched the published standard version by digest. Starting from a complete platform copy, the Assistant independently published `team-feature-pr-example@1.0.0` with owner-only approval and an additional compatibility.md review deliverable, preserving the graph and gates. The original digest stayed unchanged; conflicting copy returned 409 without overwriting edits. Both versions remained in the project catalog after API restart. Two failed initial from-scratch generations and subsequent engineering corrections are recorded honestly. No business Pipeline was started; this does not replace real Coding, PR or CI acceptance.

## Integration and permissions

The general Assistant template is version `12`, with manifest `12.0.0`. It includes context compression, todos, the LoopFactory catalog, account management and platform `SandboxFile`, `pipeline-authoring`, `project-tasks` and `skillsMiddleware` middleware. The model chooses tools from observations; no fixed call sequence is coded. Existing Assistants need explicit platform template synchronization and publication; a plugin update alone does not rewrite them.

The LoopFactory Assistant allows 512 graph steps per turn. Each tool call takes several steps. This leaves room for validation and a final reply after a multi-file repair. The setting applies only to this Assistant template.

Its template dependency installs the bundled [`sop-authoring` Skill](../../../packages/loopfactory/skill-packages/sop-authoring/SKILL.md) for the coordinating Agent. The Skill covers exact source-directory selection, live DSL schemas, identity consistency, file-stage input contracts and diagnosis-driven repair. It is copied into the installable plugin's `skills/` root, discovered and read through Skills tools, not merely mentioned in a prompt. A named existing directory is inspected directly; a similarly titled catalog entry cannot substitute for it. `valid:false` remains blocking even when a digest and preview are returned. Syntax/type diagnostics identify the file, line/column and field; input diagnostics explain the node, operation, expected schema/cardinality and actual source.

Since template `11`, the general Assistant explicitly instructs the Agent to read the Skill for inspection and diagnosis, including read-only requests, not only before editing. The Skill catalog supplies metadata and a path, not the full instructions; an enabled Skill or a successful file projection alone does not establish that the Agent read it. This remains model guidance, not a tool interceptor or automatic permission to repair files.

Read-only acceptance initially failed the Skill-reading criterion: template `10` exposed the selected Skill and its path, but the Agent called validation and capability discovery without reading it. After publishing template `11` as Assistant version `15`, a separate conversation repeated the exact original request with the same `qwen3.7-plus` selection. Its calls were `read_skill_file` → `sandbox_list_dir` → `project_pipeline_validate`; the returned Skill text matched the current source, and the draft digest remained unchanged. This verifies that read-only trigger case, not autonomous repair or universal model compliance.

Local activation on 2026-12-11 restarted the API and synchronized/published the acceptance Assistant as version `14` from template `10`. The host discovered the Skill, installed its dependency and exposed it as a default-enabled runtime capability; its served document matched the source bytes. Model selections and the archived previous Assistant graph were preserved. Read-only validation of the two existing failed drafts retained their exact digests while returning precise syntax locations and expected/actual input contracts, including Chinese diagnostics. That check covered read-only diagnostics. On December 13, separate single-turn trials repaired `feature-pr-owner-only` and authored two trilingual `bugfix` drafts. Form checks used previews. Publication, binding and execution require separate checks. See the [acceptance notes in Chinese](../../acceptance/sop-1.4.0.md).

Verification passed 36 plugin tests, plugin build/type-check/distribution checks, the platform library build, 54 parser/catalog regressions and 18 publication tests in a disposable PostgreSQL database (one optional external-package fixture skipped). Seven tool-entry runtime tests passed with a command-local exclusion of Jest's TS2589 in the unchanged conversation-control module; that test-configuration issue was not fixed or hidden in repository configuration.

The general Assistant configures `project-tasks.tools` for pipeline startup and read-only queries only; stage Assistants dispatch children and make formal decisions. Stage completion requires acceptance of the original summary; accepting only a child does not advance the pipeline.

Copying uses the authorized Project Volume and preserves edited files. Publication and unified resource management require resource administration in the current scope; project configuration requires management access. These tools do not automatically change models, accounts, environments or role bindings. Publishing an SOP does not authorize Git push, PR creation, npm release or service deployment.

## Coding file delivery

Candidate, stage and Invocation locations are cumulative requirements, not substitutes. Execution guidance requires path, size and hash checks; the stage must inspect the requested candidate and stage files and cannot accept a missing required location merely because another copy passes tests.

The [file coordinator template](../../../packages/coding-project/src/file-coordinator.template.ts) is `7` / manifest `7.0.0` and includes file tools. It receives the platform summary and required filenames, then delegates real Coding to a Runtime supporting files. Codex commits selected original-execution files as immutable Artifacts. Before stage acceptance, the platform validates required files and scope; a successful CLI report alone cannot satisfy missing evidence.

Failed collection can be recovered on the original Invocation without rerunning Coding. Recovery reuses original version identities and rejects changed candidate bytes. The next stage receives accepted filenames and SHA-256 values so the verifier can check the actual candidate before its own tests. Independent verification and formal execution-review certification remain distinct, preserving existing gates. See [acceptance conditions for delivery modules](existing-delivery.md).

Platform stage paths are planned output destinations that executors must create, not observed input locations. Before verification, coordinators inspect predecessor results and actual files, then pass confirmed paths and accepted hashes. Project paths resolve from the Runtime workspace root; delivery paths resolve from the Invocation handoff directory. Artifact export does not automatically populate planned Project paths.

## Implementation limits

Declarations compose installed capabilities with compatible inputs and outputs; they cannot register executable server code. Native code SOPs remain discoverable in the project catalog but have no editable file package. Converting an existing Coding SOP is optional, needed only when the Assistant must edit that workflow. Such conversion requires checking domain entry points, subject creation, independent roles and file contracts. New declaration authoring does not require migrating existing workflows. For example, the local-package entry still validates its fixed native templateRef.

A completed terminal graph confirms authoring, publication, binding, startup and event delivery. Coding implementation, independent testing and delivery require separate checks. Existing Coding scenarios retain formal acceptance, independent review and human gates.

[Coordinating Assistant template](../../../packages/loopfactory/src/template.ts) · [Standard SOP manifest](../../../packages/loopfactory/sops/plugin.json)

The unattended test on 2026-12-10 passed after six failed trials and fixes between trials. On trial seven, one request led the coordinating Assistant to author, publish, configure and start a new SOP. Two Codex executions handled implementation and independent verification. Both summaries received formal acceptance. Ten immutable Artifacts matched 17 Project files, and the completed pipeline resumed the original conversation. Offline checks passed 50 cases. The original npm package installed offline and passed all 33 unchanged external tests. Earlier assisted testing was separate. Formal execution-review certification requires a separate decision.
