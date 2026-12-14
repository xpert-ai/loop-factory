# Accounts and Coding Runtime

[中文](../zh-CN/accounts-runtime.md) · [English](../en/accounts-runtime.md) · [Index](index.md)

Updated on 2026-12-14. See [runtime validation scope](accounts-runtime.md#validation-scope) for the checks performed.

## Login and multiple accounts

Accounts belong to the current tenant, organization and user and use protected LoopFactory storage. The account View supports named accounts, device login, API keys, login progress and cancellation, renaming, default selection and signout. Adding an account preserves existing accounts; only a ready saved account can become the default. Saved credentials do not guarantee provider quota.

The account View supports English, Simplified Chinese and Traditional Chinese. When Claude Code is disabled, its settings remain editable and the View explains how to enable execution. Each agent has its own default account. Claude Code accepts an Anthropic API key only. Codex accepts an API key or device login.

Device login runs as an independent managed sandbox operation. Refreshing observes that operation instead of starting another login. Each invocation pins its original account; changing the default affects future invocations only. One program at a time owns an account's refresh state. Task cancellation preserves the account. Signout blocks new use before confirming termination and cleaning up through the original execution lifecycle.

## File execution and recovery

`loopfactory-codex` and `loopfactory-claude` use the host Runtime Provider interface. Both use `task.md`, `report.md` and `result.json`. Codex also writes `last-message.md`. The Agent chooses implementation, tests and repairs. Credentials use process-private attachments outside Project Files. Both CLIs use temporary home and scratch directories. Claude uses a private configuration directory and ignores inherited CLI credentials. Code in the CLI's own process tree can still access that invocation's credentials.

API restart observes the original environment and process; cancellation targets the original invocation. Missing environments, accounts or extensions never trigger replay, silent switching or host-shell fallback. Definitive pre-launch rejection differs from an uncertain outcome; missing evidence remains unknown. Process success, a passing report, task review and formal platform acceptance are separate facts.

When file delivery is interrupted, recovery checks available file sizes and SHA-256 digests against the original invocation. New Artifact versions also record a digest for the entire selection. A `delivery_source_changed` error means a selected file or the batch no longer matches. Restore the original files and retry delivery. Matching versions are reused. Earlier versions without a batch digest retain only the checks supported by their existing evidence.

## Extensions

Independent adapters use public `@xpert-ai/plugin-loopfactory/contracts` and `/extensions` to contribute authentication status, file handoff and management entries. Execution remains a host Runtime Provider and external credentials stay at their source. An unknown synthetic source has passed contract verification. Personal Runner, Pro Docker and Cloud Computer adapters remain planned.

## Validation scope

[Claude Code](../../../packages/coding-runtimes/images/nsjail-claude/README.md) is disabled by default. The Linux ARM64 CLI ran in a disposable NsJail with a simulated API. Checks covered cancellation, missing reports and report recovery after a lost launch acknowledgement. The test uses a sandbox adapter. Live model access and end-to-end Xpert delivery remain unverified.

Local Codex records cover real device login, preserving two accounts and switching defaults, reuse across tasks, API restart, cancellation and subsequent reuse. API keys, signout, refresh races and isolation have implementation/automated coverage. Real provider token rotation, real signout, the full cross-user revocation matrix and Runner-loss scenarios still need acceptance.

## Source and acceptance evidence

- [Claude Code Provider](../../../packages/coding-runtimes/src/claude.ts)
- [Codex Provider](../../../packages/coding-runtimes/src/codex.ts)
- [Account service](../../../packages/coding-runtimes/src/accounts/service.ts)
- [Account View](../../../packages/coding-runtimes/src/accounts/view.ts)
- [Multiple-account acceptance](../../../docs/implementation/multiple-coding-accounts.md)
- [Runtime acceptance](../../../docs/implementation/m3a-runtime-accounts.md)
- [Extension contract](../../../docs/plans/runtime-auth-extension-design.md)
