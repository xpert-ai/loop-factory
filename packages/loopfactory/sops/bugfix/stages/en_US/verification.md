# Verify the same test before and after the fix

Read the four implement_fix Artifacts from `previous`. Follow candidate.json to the original defect, diagnosis.json and failure-evidence.json. Check repository, baseSha, headSha, archiveSha256, caseId, testSha256, references and byte counts. Stop on any discrepancy between the candidate directory, stage copies and archive.

1. A verifier independent of the implementer delegates a new Coding Invocation. Use clean isolated directories for the baseline and frozen candidate. Keep environment, command, test content, inputs and assertions identical.
2. Replay the same case. It must fail for the original reason on the baseline and pass on the candidate. A passing baseline, unrelated failure, environmental error, changed or skipped test, or flaky result cannot pass.
3. Recheck the candidate digest. Do not patch it. Require complete evidence, before=fail, after=pass and an unchanged candidate for status=pass and original summary acceptance. Otherwise preserve failed or blocked evidence and stop.

## Deliverables

- `verification-report.md` compares both results and explains the conclusion.
- `verification.json` records the identities above, outcomes, status, original failure and candidate Artifact references, SHA-256 and byte counts.
- `verification-output.log` records the actual command, environment, output and exit status for both runs.

Write and inspect all three files at the Project stage target and this Invocation's delivery directory. The implementer's own tests cannot substitute for independent execution.
