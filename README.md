# LoopFactory

> Feature documentation: [中文](docs/features/zh-CN/index.md) · [English](docs/features/en/index.md) · [Remaining work](docs/plans/2026-12-09-remaining-work-en.md).

**Open-source Coding SOPs for Xpert: turn requirements into software with Coding Agents, independent verification and code review.**

[简体中文](README.zh-CN.md) · [Quick start](#try-your-first-pipeline) · [Architecture](#how-it-works) · [Development](#develop) · [Brand assets](assets/branding/README.md)

Bring implementation, testing, review and delivery into a shared Project. Coding Agents do the work; independent role Assistants inspect the evidence; **Xpert Project Pipeline** coordinates execution, human decisions and history.

![LoopFactory: a file-based loop from requirements through coding, verification and review to delivery](assets/branding/readme.svg)

This repository publishes **one complete Xpert plugin, `@xpert-ai/plugin-loopfactory`**: a shared workbench, Coding Agent runtime and accounts, with Coding Project, Code Review and Software Delivery as internal SOP modules.

**Development preview.** The Codex + NsJail local-package path has passed local successful-delivery and rework checks on a paired development host. Full failure-path acceptance is still in progress. Catalog availability does not establish live execution readiness. The unified plugin is not yet published. Internal modules are private; development currently uses source builds. See [compatibility and limits](#compatibility-and-limits).

## What you can build

- **Local software packages:** start from a bounded requirement, delegate to Codex, verify the fixed package independently, review its source and export the original package with evidence.
- **Code review workflows:** review immutable local Git snapshots or GitHub pull requests with correctness, security and findings-verification roles. Use the review workbench to inspect findings and control external submission.
- **Project-level delivery:** use the Software Delivery and Coding Project SOPs for configured repositories, CI, approval and delivery targets. These scenarios have additional integration and execution prerequisites.
- **A shared operations workbench:** browse authorized projects and SOPs, inspect native runs, then open the relevant project's pipeline. The catalog remains read-only; the coordinating Assistant can author SOP files and use platform tools to publish, configure and start authorized pipelines.
- **Reusable Coding Agent accounts:** manage named Codex and Claude Code accounts in a dedicated View. Select a default for each agent. New invocations reuse it within the same tenant, organization and user scope; running work keeps its original account.

## Why LoopFactory on Xpert

**One pipeline engine.** Scenario plugins define roles, handoffs and routing. The platform owns scheduling, rounds, execution identity, cancellation and recovery, so progress stays connected to the Project's existing history and permissions.

**Files as the handoff.** Requirements, candidate manifests, test output, review evidence and delivery receipts travel through authorized Project files. Agents choose implementation and verification methods; the plugin checks ownership, versions and file integrity.

**Separate execution from the application.** Coding CLI protocols live in Runtime Providers. NsJail supplies the first isolated execution environment and remains independent of Coding business rules. Public extension contracts allow future adapters to add other execution and authentication sources.

Inspired by LoopForge's role-based SOPs, LoopFactory builds these applications on Xpert's existing Project Pipeline rather than bundling a separate scheduler.

## Try your first pipeline

Start with **local package delivery** to exercise the complete Coding loop without configuring a remote repository or publishing a package. This preview requires administrator setup before an end user can run it.

1. **Prepare a compatible Xpert host.** It must support Project Pipeline, Agent Runtime Providers, scoped sandbox processes, process-private files and background account operations. Use the paired SDK described in [development](#develop). Prepare the [Codex sandbox image](packages/coding-runtimes/images/nsjail-codex/README.md) and verify access to model and login services from inside the jail.
2. **Build and install one plugin:** `@xpert-ai/plugin-loopfactory`. It registers the workbench, accounts, Runtime Provider, SOP tools, Views, Project types and role templates through the host system-plugin installation flow.
3. **Configure models and a Coding account.** Initialize the LoopFactory Assistant with an available model. Configure `LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY` as a protected, persistent Base64-encoded 32-byte server key. In **Coding Agent accounts**, add an account, complete Codex device login or enter an API key, and select a ready account as the default. See the [runtime guide](packages/coding-runtimes/README.md).
4. **Initialize the role suite and create a Coding Project.** The native application initializer publishes the coordinating entry and 14 independent scenario Assistants with the selected model. See [first-use setup](docs/implementation/unified-first-use.md).
5. **Configure the Project pipeline.** Bind `loopfactory.package-local@1.0.0` to six distinct execution Assistants: developer, verifier, correctness reviewer, security reviewer, findings verifier and delivery. Use **Check configuration** in the SOP workbench to inspect the actual binding, published roles and account sources. The scenario entry Assistant starts and observes the case. The [SOP reference](docs/product-design/processes/package-local.md) explains the binding and file contract.
6. **Start from the local-package entry Assistant in that Project**, then follow the native Pipeline view. Inspect the independent reports and exported package in Project files. If the pipeline requests rework, submit an explicit revised requirement to start a new round.

For example:

> Create a dependency-free npm package named `manual-clamp` that exports `clamp(value, min, max)`. Include tests for boundaries and invalid ranges, a README with usage examples, and a local installable archive. Run the local-package pipeline with independent verification and code review. Deliver the package and evidence in this Project.

A completed process is one part of the result. Check the tests, supported review findings and delivery receipt before accepting the software. This SOP exports a local package; it does not push code, publish to npm or grant formal platform acceptance.

For a review-only start, use a **Code Review Project**, import an immutable Git snapshot or select an authorized GitHub PR, and follow the [Code Review guide](packages/code-review/README.md).

## Repository map

| Package | Responsibility | Package name |
| --- | --- | --- |
| [loopfactory](packages/loopfactory) | SOP directory, entry Assistant and operations dashboard | `@xpert-ai/plugin-loopfactory` |
| [coding-runtimes](packages/coding-runtimes) | Codex and Claude Code Runtime Providers, account storage and management View, extension contracts | `@loopfactory/runtimes (private)` |
| [coding-project](packages/coding-project) | Coding Project type, local-package SOP, file coordinator and governed delivery scenarios | `@loopfactory/coding-project (private)` |
| [code-review](packages/code-review) | Local/GitHub review, independent review roles, findings and review workbench | `@loopfactory/code-review (private)` |
| [software-delivery](packages/software-delivery) | Repository delivery, approval, CI and release evidence workflows | `@loopfactory/software-delivery (private)` |
| [shadcn-ui](packages/shadcn-ui) | Shared UI components, theming and localization | internal |
| [plugin-dev-harness](tools/plugin-dev-harness) | Plugin lifecycle and packaging validation | development tool |

The SOP packages are private implementation modules of one product. They share one installation identity and the `loopfactory` entity namespace while retaining separate roles, project authorization and governed actions.

## How it works

```mermaid
flowchart LR
  U[User requirement] --> E[Scenario entry Assistant]
  E --> P[Xpert Project Pipeline]
  P --> D[Developer Assistant]
  D --> R[Runtime Provider]
  R --> C[Codex in NsJail]
  C --> F[Fixed candidate and Project files]
  F --> V[Independent verification]
  V --> Q[Code Review roles]
  V -->|Rework| H[Explicit requirement revision]
  Q --> O[Pipeline routing]
  O --> A[Original package and evidence]
  O -->|Review feedback| H
  H -->|New pipeline round| D
```

The platform dispatches and observes each stage. Candidate digests tie verification and review to the software being delivered. Rework creates a new native round after a revised requirement; recovery observes the original execution instead of silently rerunning it.

Credentials are encrypted in the plugin's shared account store. The CLI receives them through a process-private attachment, outside Project files and deliverables. Read the [account and isolation boundaries](packages/coding-runtimes/README.md#private-execution-files), including access by the CLI's own child processes.

## Develop

Use **Node.js 22.14+** and the exact pnpm version declared in [`package.json`](package.json), via Corepack. Clone this repository and prepare a compatible Xpert source checkout with its dependencies installed.

This repository uses pnpm workspaces and native recursive scripts. Builds follow workspace dependency order with one package at a time. Root `test` and `typecheck` build the workspace first so they also work without pre-existing `dist` output.

This preview builds Contracts and the Plugin SDK together from the Xpert commit in [`tools/host-sdk-source.json`](tools/host-sdk-source.json) and the [localized declaration and form patch](tools/host-sdk-i18n.patch). Use a clean checkout at that commit. The script checks the patch SHA-256, applies it to a temporary copy and verifies both archive digests against the lockfile before replacing the local preview. The source checkout stays clean. Prepare the pair before installing this workspace.

```sh
node tools/prepare-host-sdk.mjs /absolute/path/to/pinned-xpert
node tools/ci-sdk.mjs
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm typecheck
corepack pnpm test
corepack pnpm verify
corepack pnpm pack:plugins
corepack pnpm test:archive packages/loopfactory
```

`prepare-host-sdk` records both archives' source commit and digests; `ci-sdk` verifies their SHA-512 against the lockfile. CI uses the same fixed-source build and verifies cached archives too, without a manually hosted SDK URL. `verify` checks brand generation, metadata, plugin lifecycles and built View assets. `pack:plugins` writes plugin tarballs and a SHA-256 manifest under ignored `artifacts/`; it does not publish packages or install them in a host. `test:archive` checks isolated imports using this workspace's tested host dependencies; a compatible host checkout can also be supplied.

Both local archives must match the workspace file dependencies and lockfile. Workspace overrides pin Contracts and the Plugin SDK for all consumers, including automatically installed peers. Their upstream version is **3.42.0**, but these source builds are not the public npm release of that version. Public SDK **3.43.0** still lacks the required Provider delivery-recovery contract as of 2026-12-11. Version ranges alone do not establish host compatibility.

To edit the identity, update [`tools/brand.mjs`](tools/brand.mjs), run `corepack pnpm brand:generate`, and inspect [`assets/branding/preview.html`](assets/branding/preview.html). Generated SVGs and per-package modules are committed source assets; they need no CDN or shared runtime package.

## Compatibility and limits

- **Runtime selection.** Codex uses `loopfactory-codex`. The optional [Claude Code provider](packages/coding-runtimes/images/nsjail-claude/README.md) uses `loopfactory-claude` with a separate API key. It is disabled by default. The Linux CLI has been checked with a simulated API. Live Claude delivery through NsJail remains unverified.
- **Paired host required:** generic runtime, sandbox and recovery capabilities must be present. Installing a plugin or upgrading an SDK does not upgrade the server. See the [host capability/change record](docs/plans/platform-change-review.md).
- **Preview SOPs:** local-package delivery has working local success and rework paths, with remaining exception cases tracked in the [acceptance record](docs/implementation/acceptance.md). The [standard SOP bundle](docs/features/en/sop-authoring.md) covers design review and freeze, feature implementation, bug fixes, frontend preview approval and release to an approved external target. Remote PR delivery and external installation still require end-to-end verification.
- **Environment prerequisites:** default templates use authorized Runtime Bindings and public capabilities. Coding Project formal review/acceptance and Software Delivery CI/release requirements still apply; their complete NsJail execution paths need separate acceptance. Core does not require a particular external execution product.
- **Separate model and CLI connections:** role Assistants need a working platform model; each CLI needs its own valid account. Logging in to one does not configure the other. Account reuse stays within the existing user and organization scope.
- **Bounded artifacts:** local-package candidates are limited to 24 MiB per file and 64 MiB total. Larger delivery artifacts require further work. An Agent's pass report does not approve a human gate or authorize external publication.

## Contribute

Use [LoopFactory Issues](https://github.com/xpert-ai/loop-factory/issues) for scenario, runtime and View problems; generic platform issues belong in [Xpert](https://github.com/xpert-ai/xpert/issues). Include package versions, required host capabilities, reproduction steps and sanitized logs. Keep account credentials, encryption keys and private project data out of reports.

Useful areas to contribute: reproducible host setup, remaining failure-path coverage, additional Coding CLI providers, independent environment adapters, and clearer onboarding. Preserve the platform's pipeline ownership and keep Coding-specific decisions in the plugins. See the [extension design](docs/plans/runtime-auth-extension-design.md), [file-handoff principles](docs/plans/file-handoff-and-agent-autonomy.md) and [source provenance](docs/migration/sources.json).

## License

The aggregate package includes MIT and AGPL-3.0 components. Existing component licenses remain unchanged; see each LICENSE and [NOTICE.md](NOTICE.md). The root MIT license does not relicense imported AGPL code.

## Release automation

[CI](.github/workflows/ci.yml) validates and packs one plugin. [Release](.github/workflows/release.yml) verifies the paired SDK but explicitly skips version PRs and npm publication while preview archives are pinned. Changesets and npm OIDC remain available after migration to a tested public SDK. See the [release guide](docs/development/releasing.md).
