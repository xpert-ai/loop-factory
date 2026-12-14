# Issue the release receipt

1. Read `requirement` and the accepted verification.json and verification.log in `previous`. Follow the references to the original candidate, acceptance, approval-request.json, human_approval decision and operation.json. Validate Artifact versions, digests and sizes. Match runId, roundId, packageName, packageVersion, artifactId, versionId, sha256, size, targetId and operationId throughout.
2. Require the approved scope, a successful operation and independent live verification with status=pass for every requiredChecks entry. Stop on gaps, failed or unknown results, supersession or recovery. Retain diagnostics, withhold summary acceptance and issue no success receipt.
3. In `release-receipt.json` record the verified identities, actual deployment receipt, decision reference, evidence links and timestamps. Include actual Git commit or PR identifiers and links only when applicable. Never invent receipts or perform remote writes. Explain impact, checks, deviations and remaining limits in `release-report.md`.

Write both redacted files to the assigned Project destinations and the current Invocation delivery directory. Verify both copies and exported Artifacts before accepting the original summary.
