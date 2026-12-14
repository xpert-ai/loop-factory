# Reproduce the failure on the original baseline

Read the defect report, expected and observed behavior, steps and environment from the original `requirement`. Confirm the authorized project paths repositoryPath and candidateDirectory, repository, baseRef, baseSha, headRef, nonempty requiredChecks and permitted scope. Ask for missing inputs.

1. Verify the unmodified baseSha in isolation. Freeze the caseId, test, inputs, assertions, command, dependency versions and configuration. Preserve a replayable fixture and environment or immutable references. Record testSha256 and exclude secrets.
2. Repeat the test against the baseline. Capture real output, exit status and time. Confirm the reported failure consistently occurs. Missing dependencies, timeouts and unrelated errors do not prove this defect.
3. If reproduction is inconclusive, record `needs_information`, attempts and missing details. Stop, request clarification and withhold summary acceptance. This report value cannot change platform state. Only a confirmed failure merits `reproduced`.

## Deliverables

- `reproduction-report.md` records the environment, steps, expected and actual behavior and conclusion.
- `failure-evidence.json` records the target, scope, baseSha, caseId, testSha256, fixture reference, command, failure signature and status.
- `reproduction-output.log` preserves redacted raw output and exit status.

Delegate to a managed Coding Runtime. Write the files to the Project stage target and this Invocation's delivery directory, relative to their respective roots. Inspect both copies before accepting the original summary. Do not push, operate on PRs or publish.
