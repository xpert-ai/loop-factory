# Prepare a reviewable design

Read `requirement` and the accepted `previous` evidence. Locate requirements.md and open-questions.json. Verify each Artifact version, sha256 and size in bytes. Require status=ready and no unresolved blocker.

- `proposal.md` explains the approach, components, data flow, alternatives, trade-offs, dependencies, migration risks and recovery plan.
- `interfaces.md` defines inputs, outputs, errors, access rules and compatibility. If no interface changes, explain why and document the existing boundary.
- `acceptance-plan.md` maps each requirement ID to preconditions, steps, observable results and failure cases. Describe future checks without claiming they ran.
- `revision.json` assigns a unique revisionId, cites both input Artifact versions and lists fileName, sha256 and size for the three documents above. Hash their final bytes. Exclude the manifest itself. The reviewer obtains the four exported versions after acceptance.

Delegate a document-only Coding Invocation. Write all four files to the planned Project targets and the Invocation handoff directory. Verify both copies and exported Artifacts before accepting the original summary. Stop on missing coverage, conflicting constraints or digest mismatch. Do not edit code, run deployment or approve your own work.
