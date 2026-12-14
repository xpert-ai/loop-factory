# Apply the minimal fix and freeze the candidate

Follow `previous` to diagnosis.json, the report from diagnose_root_cause and its failure evidence. Verify the original request, scope, baseSha, caseId and testSha256. Stop without a reliable reproduction and confirmed cause.

1. Delegate to a managed Coding Runtime. Start at the exact baseline in an authorized isolated directory. Fix only the cause. Preserve user edits, the baseline, test, inputs and assertions. Include regression coverage. Never skip the test, weaken assertions or change expected behavior to make it pass.
2. Run the original test and related regressions. Record results. Create a local candidate commit and verify headSha. Do not push or operate on a PR.
3. Archive source, tests and replay instructions from that candidate. Verify the candidate directory and both Project and Invocation copies. Failed tests, scope changes or missing evidence block summary acceptance.

## Deliverables

- `candidate.tar.gz` contains the reproducible candidate without credentials, caches, dependency directories or .git.
- `candidate.json` records repository, baseRef, baseSha, headRef, headSha, archiveSha256, caseId, testSha256, requiredChecks, a file inventory and diagnosis and reproduction Artifact references with SHA-256 and byte counts.
- `fix-report.md` describes the cause, minimal change, tests and residual risks.
- `test-output.log` preserves actual commands, output and exit status.

Write all four files relative to the Project and Invocation delivery roots respectively. Inspect both copies before accepting the original summary. Changes to the candidate require fresh verification, review and approval.
