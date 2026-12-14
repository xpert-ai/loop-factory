# Review feasibility and risk independently

Use a reviewer and Coding Invocation independent of the designer. Read `requirement` and the accepted `previous` evidence. Follow revision.json to both requirements files. Check the revisionId and all four design Artifacts, including the manifest, against the accepted versions. Recompute sha256 and size in bytes from the originals. Never rewrite the design.

- `review.md` records evidence for each finding, its impact and recommended resolution. Check feasibility, dependencies, security, compatibility, recovery, alternatives and traceability from each requirement to interface behavior and acceptance checks.
- Only after all blockers are resolved, write `approval-request.json` with status=ready, scope=design_freeze, runId, roundId, generation, revisionId and the exact six input references. Include fileName, artifactId, versionId, sha256 and size for each. Ask the project owner or manager to freeze only this revision.

If evidence is missing, the revision changed or any blocker remains, retain the diagnosis and withhold summary acceptance. Review revisions afresh. On success write both files to the planned Project targets and the Invocation handoff directory. Verify both copies and exported Artifacts before accepting the original summary. Only the native human gate authorizes a freeze. Do not implement the proposal.
