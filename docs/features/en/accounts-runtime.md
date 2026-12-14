# Accounts and Coding Runtime

[中文](../zh-CN/accounts-runtime.md) · [English](../en/accounts-runtime.md) · [Index](index.md)

Updated on 2026-12-14. See [runtime validation scope](accounts-runtime.md#validation-scope) for the checks performed.

## Login and multiple accounts

Accounts belong to the current tenant, organization and user and use protected LoopFactory storage. The account View supports named accounts, device login, API keys, login progress and cancellation, renaming, default selection and signout. Adding an account preserves existing accounts; only a ready saved account can become the default. Saved credentials do not guarantee provider quota.

The account View supports English, Simplified Chinese and Traditional Chinese. When Claude Code is disabled, its settings remain editable and the View explains how to enable execution. Each agent has its own default account. Claude Code accepts an Anthropic API key only. Codex accepts an API key or device login.

Device login runs as an independent managed sandbox operation. Refreshing observes that operation instead of starting another login. Each invocation pins its original account; changing the default affects future invocations only. One program at a time owns an account's refresh state. Task cancellation preserves the account. Signout blocks new use before confirming termination and cleaning up through the original execution lifecycle.

## File execution and recovery

`loopfactory-codex` and `loopfactory-claude` use the host Runtime Provider interface. Both use `task.md`, `report.md` and `result.json`. Codex also writes `last-message.md`. The Agent chooses implementation, tests and repairs. Credentials use process-private attachments outside Project Files. Both CLIs use temporary home and scratch directories. Claude uses a private configuration directory and ignores inherited CLI credentials. Code in the CLI's own process tree can still access that invocation's credentials.

If the launch request is interrupted and the outcome is uncertain, the invocation stays `unknown` and keeps its original account reserved. Restore access to the original Runner, then inspect or cancel the original invocation. Changing the default only affects new tasks. Avoid resubmitting the same work.

Recovery checks the invocation, environment and process identities. When the Runner has already confirmed a pre-launch rejection or an exit, the provider uses that receipt. A missing account reservation alone cannot confirm cancellation. Permanent loss of the environment can leave the account busy indefinitely if termination cannot be confirmed. Recovery never replays the command, switches environments or falls back to the host shell. Process exit, an agent report, task review and formal platform acceptance are separate outcomes.

When file delivery is interrupted, recovery checks available file sizes and SHA-256 digests against the original invocation. New Artifact versions also record a digest for the entire selection. A `delivery_source_changed` error means a selected file or the batch no longer matches. Restore the original files and retry delivery. Matching versions are reused. Earlier versions without a batch digest retain only the checks supported by their existing evidence.

## Extensions

Independent adapters use public `@xpert-ai/plugin-loopfactory/contracts` and `/extensions` to contribute authentication status, file handoff and management entries. Execution remains a host Runtime Provider and external credentials stay at their source. An unknown synthetic source has passed contract verification. Personal Runner, Pro Docker and Cloud Computer adapters remain planned.

## Validation scope

[Claude Code](../../../packages/coding-runtimes/images/nsjail-claude/README.md) is disabled by default. The Linux ARM64 CLI ran in a disposable NsJail through a test adapter with a simulated API. Checks covered cancellation, missing reports, lost launch responses and removal of the runtime during a request. Repeated cancellation after runtime loss kept the account reserved without launching another CLI. Live model access and end-to-end Xpert delivery remain unverified.

A temporary PostgreSQL database covered eight workers competing for one account, tenant and user isolation, default switching and recovery after a lost cleanup response. Local Codex records cover real device login, reuse across tasks, API restart and cancellation. Real provider token rotation, real signout, cross-user revocation and outages of the shared Runner still need separate validation.

## Source and acceptance evidence

- [Claude Code Provider](../../../packages/coding-runtimes/src/claude.ts)
- [Codex Provider](../../../packages/coding-runtimes/src/codex.ts)
- [Account service](../../../packages/coding-runtimes/src/accounts/service.ts)
- [Account View](../../../packages/coding-runtimes/src/accounts/view.ts)
- [Multiple-account acceptance](../../../docs/implementation/multiple-coding-accounts.md)
- [Runtime acceptance](../../../docs/implementation/m3a-runtime-accounts.md)
- [Runtime extension provider](../../../packages/coding-runtimes/src/extensions/provider.ts)
