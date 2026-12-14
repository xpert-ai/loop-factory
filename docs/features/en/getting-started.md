# Installation, entry points and setup checks

[中文](../zh-CN/getting-started.md) · [English](../en/getting-started.md) · [Index](index.md)

Updated on 2026-12-14. See [runtime validation scope](accounts-runtime.md#validation-scope) for the checks performed.

LoopFactory ships as one `@xpert-ai/plugin-loopfactory` plugin containing Coding Project, Code Review and Software Delivery modules, plus shared runtimes, accounts and a dashboard. Internal packages are not installed separately. Project Pipeline owns scheduling; Agent Invocation owns execution lifecycle.

## Workflow

1. An administrator installs the single plugin on a compatible host, checks the schema and configures `runtimes`. The local-package example uses Codex on NsJail. [Claude Code](../../../packages/coding-runtimes/images/nsjail-claude/README.md) requires an additional runner layer and explicit enablement.
2. Initialize the app with a main model to publish the coordinating entry Assistant and 14 scenario assistants. Create a project and configure its SOP and role bindings in the native Pipeline page.
3. Save an account for the selected CLI in the account View, then select **Check configuration** in the SOP tab. Local package delivery requires six different published assistants: developer, verifier, correctness reviewer, security reviewer, review verifier and delivery assistant.
4. Start work through the scenario entry and monitor it in the dashboard. Catalog tools only read and navigate. The general Assistant separately receives platform file, pipeline-authoring and project-task tools; see [SOP authoring](sop-authoring.md).

## Check results

`loopfactory_preflight` checks current project access, templates, binding selection, published roles, static configuration and authentication sources. Multiple bindings require an explicit choice; invalid or unauthorized bindings are not replaced. Results are `blocked` or `needs_verification`, not a guarantee of model quota, runtime authorization, remote access or working file capabilities.

The dedicated package entry fixes its SOP and can call `loopfactory_preflight({})` in the current project. The general entry selects from the catalog enum. Checks never start work. Catalog `not-verified` describes unverified execution conditions, not missing implementation.

## Validation scope

Local records cover plugin loading, publication of 15 assistants, real-model setup checks, browser navigation and two-round package delivery. December 9 records also cover fixed-SOP parameters and start recovery. Public SDK compatibility, remote CI and npm publication require separate verification; paired local success does not establish public-install availability.

## Source and acceptance evidence

- [Assistant suite](../../../packages/loopfactory/src/suite.ts)
- [Catalog](../../../packages/loopfactory/src/catalog.ts)
- [Preflight](../../../packages/loopfactory/src/preflight.ts)
- [Tools](../../../packages/loopfactory/src/middleware.ts)
- [Local acceptance](../../../docs/implementation/unified-first-use.md)
