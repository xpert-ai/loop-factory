# Verify actions, responses and visual results

An independent verifier delegates a new browser-capable Coding Invocation. Follow `previous` through preview.json to candidate.json and acceptance.json. Verify Artifact versions, SHA-256 and byte counts. Check previewId, headSha, archiveSha256, buildSha256 and expiresAt against the live preview before and after testing.

- `browser.json` records those identifiers, input Artifact references, browser version and results by caseId and viewport. Open the actual routes, click, type and submit. Compare expected and observed UI states, errors and side effects. Check layouts against the agreed visual reference, including overflow, clipping and overlap. Explain differences.
- `network.log` links each caseId to observed methods, sanitized paths, status and response assertions, or verifies that no request occurred when expected. Exclude credentials, private payloads and signed URLs.
- `screenshots.zip` contains sanitized before and after images indexed by caseId, state and viewport.

Screenshots alone cannot pass. Missing browser access, stale previews, skipped cases, unexpected requests, unhandled errors or unapproved differences block acceptance. Require status=pass on a nonempty suite. Write all three files to the planned Project targets and Invocation handoff directory. Verify both copies and exported Artifacts before accepting the original summary. Do not modify the candidate.
