# Build a verifiable temporary preview

Read `requirement` and the accepted `previous` evidence. Verify candidate.json, candidate.tar.gz and test-output.log by Artifact version, SHA-256 and byte count. Check headSha and archiveSha256 before delegating an isolated build from that archive to an authorized Coding Invocation. Do not modify the candidate or deploy to production.

- `preview.json` records a unique previewId, headSha, archiveSha256, buildSha256 for the served build, the candidate Artifact references, a credential-free preview URL, authorized audience, expiry (expiresAt), cleanup owner and how to verify the live build identity.
- `build.log` records the toolchain, commands, exit codes, checks of the actual entry page and assets, and observation time. Remove secrets, signed links and private data.

Verify the preview is accessible to the browser verifier and human approver under the agreed access policy. A local process or HTTP 200 alone is insufficient. If access, build identity, expiry or cleanup is uncertain, report status=blocked and withhold acceptance. Write both files to the planned Project targets and Invocation handoff directory. Check both copies and exported Artifacts before accepting the original summary. Rebuilds invalidate prior checks and approval.
