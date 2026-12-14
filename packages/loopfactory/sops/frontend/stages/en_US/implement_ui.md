# Implement the UI and freeze the candidate

Read `requirement` and locate pages.md and acceptance.json from `previous`. Check the accepted Artifact versions, SHA-256 and byte counts. Delegate implementation and tests to a managed Coding Invocation in an isolated checkout at baseSha. Preserve existing work and all caseId expectations.

- `candidate.tar.gz` contains the source, tests, lockfile and replay instructions from a verified local commit. Exclude secrets, caches, dependencies and Git metadata.
- `candidate.json` records repository, baseRef, baseSha, headRef, the actual nonempty headSha, archiveSha256, inventory, build commands, requiredChecks and both input Artifact references with hashes and sizes. Confirm the archive matches the committed tree.
- `test-output.log` records commands, test results and exit codes. Redact sensitive values.

Write all files to the planned Project targets and the Invocation handoff directory. Check both copies and exported Artifacts. Missing identity, scope changes, failed or skipped checks block acceptance of the original summary. Do not push or open a PR. Candidate changes require a fresh preview, verification, review and approval.
