# @xpert-ai/plugin-loopfactory

## 0.2.1

### Patch Changes

- 3adfe88: Publish the paired packages through npm Trusted Publishing so the release receives provenance attestations.

## 0.2.0

### Minor Changes

- b0ff729: Add an authorized cross-project overview with project and SOP drill-down, execution metrics and receipt-based local package delivery analytics.
- bd51664: Publish LoopFactory as one plugin with shared Coding Agent accounts and runtime, a workbench, and three internal SOP modules: Coding Project, Code Review and Software Delivery.
- c4d2888: Connect native Pipeline starts to the initiating conversation and provide sealed delivery files through authorized resource cards and View downloads. Entry Assistants can inspect Pipeline context and choose how to present committed results.
- eba96b5: Add Xpert plugin development with reviewed file handoff, current-host installation, Assistant acceptance and optional Git and npm publishing. Retire the old local and current-host entry points while keeping historical runs and external CLI delivery.

### Patch Changes

- 55ac69a: Add an optional Codex Computer adapter for local package pipelines. Select the implementation runtime, verify immutable project exports and retain the existing isolated verification and ZIP delivery steps.
- c4d2888: Initialize Code Review from current entity metadata with scoped pipeline constraints and Assistant ownership; remove historical migration and adoption paths. Validate database behavior and isolated package installation in the release workflow using a pinned toolchain.
- a68ffe6: Offer new projects from the Coding SOP catalog. Resolve the selected workflow and its assigned assistants in the user's installation before confirming setup.

  Review templates 1.2.0 separate correctness, security and findings verification. Software delivery 1.3.0 uses dedicated developer and reviewer appointments. Refresh the installed assistant templates and verify assignments before configuring new runs. Saved project bindings are not rewritten.

- c4d2888: Add English and Chinese action titles for the project, SOP catalog, configuration preflight and pipeline run tools through `metadata.toolName`. Keep translations in packaged server-side locale catalogs and cover all bundled business tool titles through their middleware adapters.

  Bundled tools with business parameters accept an optional top-level `changeSummary` of up to 240 characters after trimming. The host still prioritizes registered titles. The display text stays out of business requests and cannot replace required summaries. Tools with no parameters still take only `{}`.

- c4d2888: Give the local package entry Assistant read-only configuration discovery and actionable start-failure receipts. Clarify optional binding selection, preserve request identity during correction, and distinguish read-only rejection from unknown execution outcomes without automatic replay.

  Bind dedicated preflight tools to the Assistant's validated fixed SOP configuration without exposing a model-supplied SOP key. General entry tools expose the exact catalog enum, and package recovery receipts match the dedicated parameter schema.

- c4d2888: Emit a resource card after `file_delivery_start` returns a committed pipeline instance. The card uses the delivery title and opens the existing Project timeline with that instance selected, without pinning a round. Retries retain the same resource identity. Card emission failures preserve the successful start receipt and never restart pipeline work.
- c4d2888: Initialize the unified role suite, check current-project SOP configuration, and use authorized runtime capabilities in default templates. Preserve original Coding account ownership when a process is rejected before launch or cancelled with authoritative evidence.
