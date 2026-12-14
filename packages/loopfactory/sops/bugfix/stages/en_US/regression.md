# Run regression tests on the frozen candidate

Read verify_fix evidence from `previous`. Require status=pass, before=fail and after=pass in verification.json. Trace caseId, testSha256, baseSha, headSha, archiveSha256 and the regression scope in diagnosis.json.

1. The independent verifier tests affected modules, boundaries and neighboring behavior in isolation on the same frozen candidate. Exercise every case listed in the diagnosis and check expectations. Repeating only the original defect case is insufficient.
2. Check the candidate digest before and after. Never modify the candidate. For empty, failed, missing, skipped or unknown results, preserve diagnostics, stop and withhold summary acceptance. Record status=pass only when all related tests ran and passed.
3. Write the three files to the Project stage target and this Invocation's delivery directory. Inspect both copies before accepting the original summary.

## Deliverables

- `regression-report.md` lists impact, coverage, risks and conclusion.
- `regression.json` records candidate identity, case results, status, verification and earlier Artifact references, SHA-256 and byte counts.
- `regression-output.log` preserves actual commands, output and exit status.
