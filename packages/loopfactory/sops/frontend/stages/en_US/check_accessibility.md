# Check accessibility and regressions

Read `previous` and verify the accepted browser.json, screenshots.zip and network.log by Artifact version, SHA-256 and byte count. Require status=pass. Follow the references to acceptance.json and preview.json. Recheck previewId, headSha, archiveSha256, buildSha256 and expiry on the live preview. Delegate a separate verification Invocation without modifying the candidate.

- `accessibility.json` records those identities, browser evidence references and results by caseId. Complete keyboard-only journeys. Check focus order, visible focus, dialog entry and return, roles, accessible names, error announcements, contrast and reflow at zoom and narrow widths. Record methods, observations and failures. Automated scans alone cannot establish conformance.
- `regression.log` records the agreed adjacent paths, actions, expected and observed results, commands and exit codes where applicable.

Require status=pass for both nonempty sets with no missing, skipped, failing or inconclusive required cases. Stop on an inaccessible or changed preview. Write both files to the planned Project targets and Invocation handoff directory. Verify both copies and exported Artifacts before accepting the original summary.
