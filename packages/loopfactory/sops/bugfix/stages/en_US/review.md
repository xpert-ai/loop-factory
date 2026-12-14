# Review the fix independently

Read the original `requirement` and the regression_check report from `previous`. Require status=pass in both regression.json and verification.json.

1. Follow Artifact references through the original failure, diagnosis, implementation, independent comparison and regression logs. Check caseId, testSha256, baseSha, headSha and archiveSha256. Confirm the unchanged test failed for the reported reason on the baseline and passed on the candidate, with complete regression coverage.
2. Delegate a Coding Invocation independent of implementation and verification to review the exact source diff. Check cause, minimal scope, correctness, security and regression risks without changing the candidate.
3. Preserve diagnostics and withhold summary acceptance for blocking findings, missing files or unknown results. Changes require a new freeze, verification, regression and review. Request approval only after passing.

## Deliverables

- `review-report.md` records impact, evidence, findings and blockers.
- `approval-request.json` records status=ready/failed/blocked, repository, baseRef, baseSha, headRef, headSha, archiveSha256, nonempty requiredChecks, original defect and stage Artifact references, SHA-256, byte counts, PR title, body and existing number if applicable. Request only a non-forced push and creation or update of the specified PR.

Write both files to the Project stage target and this Invocation's delivery directory. Inspect both before accepting the original summary. The request grants no authority. Only formal approval by this run's native human_gate permits PR operations. Do not merge, publish or deploy.
