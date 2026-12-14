# Review the code and request a human preview

Read `requirement`, accessibility.json and regression.log from `previous`. Trace accepted Artifact versions, SHA-256 and sizes back through browser.json, network.log, screenshots.zip, preview.json, the candidate and acceptance.json. Require status=pass and full caseId coverage. Check previewId, buildSha256, headSha, archiveSha256 and expiresAt against the live preview.

- Delegate a Coding Invocation independent of implementation and verification to inspect the actual baseSha to headSha diff. In `review-report.md` record findings on scope, behavior, accessibility, security, data exposure, regressions and evidence gaps. Never modify the candidate.
- Only with no blockers, write `approval-request.json` with status=ready, runId, roundId, repository, baseRef, baseSha, headRef, headSha, archiveSha256, previewId, buildSha256, expiresAt, a safe preview link, key steps to replay, evidence references and digests, nonempty requiredChecks, PR title, body and any existing number.

Ask the owner or manager to open this preview, check the key journeys and explicitly authorize only the non-forced push and creation or update of the specified PR. The request grants no permission. Stop if the preview is unavailable or any evidence conflicts. Write both files to the planned Project targets and Invocation handoff directory. Check both copies and exported Artifacts before accepting the original summary.
