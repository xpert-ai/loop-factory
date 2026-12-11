# Accounts and Coding Runtime

[中文](../zh-CN/accounts-runtime.md) · [English](../en/accounts-runtime.md) · [Index](index.md)

Reviewed on 2026-12-09. Acceptance statements refer to existing records; this documentation review did not rerun business acceptance.

## Login and multiple accounts

Accounts belong to the current tenant, organization and user and use protected LoopFactory storage. The account View supports named accounts, device login, API keys, login progress and cancellation, renaming, default selection and signout. Adding an account preserves existing accounts; only a ready saved account can become the default. Saved credentials do not guarantee provider quota.

Login runs as an independent managed sandbox operation. Refreshing observes that operation instead of starting another login. Each invocation pins its original account; changing the default affects future invocations only. One program at a time owns an account's refresh state. Task cancellation preserves the account. Signout blocks new use before confirming termination and cleaning up through the original execution lifecycle.

## File execution and recovery

`loopfactory-codex` runs the CLI through the host Runtime Provider. Handoff uses `task.md`, `report.md`, `result.json` and `last-message.md`; the Agent chooses implementation, tests and repairs. Credentials use process-private attachments outside Project Files. HOME, TMPDIR and CODEX_HOME are separate. Code in the CLI's own process tree can still access that invocation's credentials.

API restart observes the original environment and process; cancellation targets the original invocation. Missing environments, accounts or extensions never trigger replay, silent switching or host-shell fallback. Definitive pre-launch rejection differs from an uncertain outcome; missing evidence remains unknown. Process success, a passing report, task review and formal platform acceptance are separate facts.

## Extensions

Independent adapters use public `@xpert-ai/plugin-loopfactory/contracts` and `/extensions` to contribute authentication status, file handoff and management entries. Execution remains a host Runtime Provider and external credentials stay at their source. An unknown synthetic source has passed contract verification; Claude, personal Runner, Pro Docker and Cloud Computer adapters remain planned.

## Validation scope

Local records cover real device login, preserving two accounts and switching defaults, reuse across tasks, API restart, cancellation and subsequent reuse. API keys, signout, refresh races and isolation have implementation/automated coverage. Real provider token rotation, real signout, the full cross-user revocation matrix and Runner-loss scenarios still need acceptance.

## Source and acceptance evidence

- [Codex Provider](../../../packages/coding-runtimes/src/codex.ts)
- [Account service](../../../packages/coding-runtimes/src/accounts/service.ts)
- [Account View](../../../packages/coding-runtimes/src/accounts/view.ts)
- [Multiple-account acceptance](../../../docs/implementation/multiple-coding-accounts.md)
- [Runtime acceptance](../../../docs/implementation/m3a-runtime-accounts.md)
- [Extension contract](../../../docs/plans/runtime-auth-extension-design.md)
