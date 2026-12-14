# Verify the accepted package

1. Read `requirement`. Locate one immutable package and the source SOP, its version, original run and acceptance records. Open the original Artifact by artifactId and versionId. Check packageName and packageVersion against the actual package, then recompute sha256 and size in bytes. Never rebuild, repackage or substitute it.
2. Match the source SOP’s required verdicts to that exact version and digest. If it requires formal platform acceptance, read the accepted decision for that version. A task summary, a build log or a test report alone cannot supply a missing decision. Stop on missing, revoked, ambiguous or inconsistent evidence. Preserve diagnostics and withhold summary acceptance.
3. Record the six identity fields and immutable evidence references in `candidate.json`. In `acceptance.md` list each required verdict, source reference and observed result. Do not write to a target.

Write both files to the assigned Project destinations and the current Invocation delivery directory. Check both copies and the exported Artifacts before accepting the original summary. Omit secrets from all evidence.
