> **Internal LoopFactory module (private).** Install and configure `@xpert-ai/plugin-loopfactory`; this module is bundled in that single plugin and is not published independently. See the [repository guide](../../README.md).

# LoopFactory Runtimes

Private development preview. Requires the approved platform changes and paired Contracts/SDK archives built from the immutable upstream commit in [`tools/host-sdk-source.json`](../../tools/host-sdk-source.json). CI builds and verifies the same archives; a published npm version alone does not establish compatibility. Business execution uses the existing Runtime Provider/Invocation lifecycle; it never falls back to the API host shell.

## Account setup and reuse

An administrator enables the plugin and configures the CLI executable inside the sandbox. Codex uses `executable`, `model` and `baseUrl`. Device login uses `sandboxProvider` (default `nsjail`). Both runtimes use `proxyUrl` and `timeoutSeconds`.

[Claude Code](images/nsjail-claude/README.md) requires both `enabled` and `claudeEnabled`. The latter defaults to false. Set `claudeExecutable` to the absolute sandbox path and optionally set `claudeModel`. Use the host's authorized runtime selection to choose `loopfactory-claude` / `claude-sandbox`. A catalog entry alone does not establish that the CLI, network or provider quota is available.

Configure `LOOPFACTORY_ACCOUNT_ENCRYPTION_KEY` in the server's protected environment: a Base64-encoded 32-byte key. Preserve it across restarts with the account database. Do not put it in the repository, plugin public configuration or acceptance receipts. Accounts are personal within the existing tenant/organization/user scope, with multiple named accounts and one selected default per Coding Agent.

Use the **Coding Agent accounts** View to add a named account, then save an API key for that agent. Codex also supports device login. Adding an account preserves existing credentials. Select **Use by default** on a ready account to direct future programs to it. Device login is an independent managed sandbox operation, with a 15-minute deadline. Refreshing the View observes the original operation and collects its result; it does not start another login. Credentials are encrypted in the plugin-owned account table and are never returned by the View or exposed as model tools.

Every new invocation uses the default account for its own agent. Changing the default leaves running invocations pinned to their original accounts. Account use is reserved durably before credential delivery; another simultaneous invocation receives a busy result. For device logins, the original Codex CLI's refreshed file is saved before its attachment is released. Cancellation keeps the account. Signout blocks new calls immediately and, when a program is active, waits for the existing Invocation lifecycle to stop and collect it before erasing credentials. Uncertain execution cannot be silently replaced.

Current strict runtime configuration does not accept plugin-wide `authentication`/`apiKey` fields. Configure credentials through the account View; they are not silently copied from plugin configuration.

## Private execution files

P5 supplies process-bound private files, outside Project Files, Artifacts and workspace archives. The private handle contains ownership references only. `CODEX_HOME` lives in this attachment; HOME and TMPDIR are separate ephemeral directories. Codex uses its file credential store. Task commands contain paths, not credential bodies, and tasks no longer perform device login.

The NsJail implementation allows 64 MiB per attachment and a 4 MiB file channel. Once claimed, an attachment cannot be written or attached again. Reads and release require confirmed process-tree termination; an unclaimed attachment can be safely prepared or cleaned up. An absent original attachment is an idempotent release, never a request to recreate an environment. Hosts with enforced storage budgets reject this long-lived service path until the provider can enforce the budget; the private channel does not bypass quotas.

Credentials given to the CLI can also be reached by code running inside that same invocation. This does not claim isolation from the CLI's own children. Other executions do not receive the mount. Missing private-file capability disables the account path rather than using business files or the host's home directory.

Both CLIs read `task.md` and must produce `report.md` and `result.json` under `.agent-invocations/<invocationId>`. Codex also writes `last-message.md`. The Agent chooses implementation, verification and repair. A successful report is not formal ProjectTask acceptance. Process recovery observes the original pinned environment without replay.

Both runtimes consume standard `delivery` requests. Selected invocation-relative files become immutable Artifact versions through public platform APIs, with top-level `artifacts` and `export` receipts. File-stage summaries require those references. Both providers support files, reports and recovery. Host-generated archives are unsupported. A CLI-generated `.tgz` can be selected as a file. Limits are 4 MiB per file, 24 MiB total and 30 uniquely named files. Delivery failures preserve the Coding execution outcome. Recovery reads the original sandbox without acquiring an account or starting a process. An invocation with fixed delivery paths keeps that selection. An invocation without paths can supply exact paths during authorized recovery.

The provider records paths, sizes and SHA-256 digests for files it reads during initial collection. It uses the same bytes for an explicitly selected report and its export. New immutable Artifact versions also carry a digest of the ordered file selection, including each file's size and digest. Retrying after an interrupted commit checks the entire selection before writing new versions and reuses matching versions. A changed source returns `delivery_source_changed`. Restore the original bytes before retrying. Older versions without a batch digest can only be checked against the file evidence already available. See the [approved supplement](../../docs/plans/2026-12-10-coding-sop-delivery-en.md).

## Extension contract

Import type contracts and capability keys from `@xpert-ai/plugin-loopfactory/contracts`; import `CodingContributionProvider` from `/extensions`. The contracts entry supports ESM and CJS without loading ORM entities. The decorator registers through the existing lifecycle and shared StrategyBus; it does not create an execution registry.

A trusted contribution provides `descriptor`, `status(actor)` and `handoff(invocation)`. Execution remains an ordinary Xpert Runtime Provider. `management.viewKey` is the public host-namespaced View key, opened through `workbench.navigation.open`. External credentials stay with their original source. Core imports no external environment product packages and offers no generic token export.

See [multiple accounts](../../docs/implementation/multiple-coding-accounts.md), the [architecture](../../docs/plans/runtime-auth-extension-design.md), [account design](../../docs/plans/coding-agent-auth-architecture.md), [View](../../docs/product-design/features/coding-agent-accounts.md), and [implementation/acceptance record](../../docs/implementation/m3a-runtime-accounts.md). Synthetic adapter verification and real CLI acceptance are recorded separately.

## Local networking and packaging

The [pinned ARM64 image recipe](images/nsjail-codex/README.md) describes the CLI layer. Install the generic P5 Runner/host capabilities before refreshing this plugin. Build/typecheck/test the package and verify its isolated archive with the paired host SDK.

`proxyUrl` is an explicit HTTP(S) proxy origin reachable from the jail, without embedded credentials. NsJail's public-web-only egress rejects private host addresses such as Docker Desktop's host gateway. Keep that isolation; with a host TUN VPN, use real-IP DNS for required service domains and verify HTTPS from inside the jail. Core does not modify Docker networking or inherit the host's proxy automatically.
