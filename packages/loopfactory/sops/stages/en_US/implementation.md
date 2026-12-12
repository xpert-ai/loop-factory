# Stage: Implementation and Candidate Freeze

## Goal
Implement the requested capability and produce an immutable candidate Artifact.

## Inputs
- `requirement`: the original subject and complete business context.
- `previous`: immutable `requirements.md` and `request.json` from `define_requirements`; read the real files and verify accepted hashes.

## Required delivery files
- `candidate.tar.gz`: reproducible candidate source and tests without credentials, caches, `node_modules` or `.git`.
- `candidate.json`: repository, baseRef, baseSha, headRef, exact candidate headSha, archiveSha256, and relative candidate files with SHA-256 and byte counts; retain the original request and requirements Artifact references and summaries.
- `implementation-report.md`: changes, test commands, results and unfinished items.
- `test-output.log`: actual test output and exit status; a success claim is not a substitute.

## Instructions
1. Read the requirements and acceptance criteria.
2. Implement the capability in an isolated environment.
3. Work only in the approved repository and isolated candidate directory, preserving unrelated uncommitted changes. Verify the local baseSha, create a local candidate commit and record headSha; do not push or operate on a PR in this stage.
4. Run the acceptance tests, archive the candidate source, tests and reproduction notes, and calculate real byte digests. All Project and Invocation copies must exist and match.
5. A failed test, missing required file, unknown execution or requirement deviation blocks acceptance. Do not use a coding retry to recover a missing delivery.

## File contract
- Delegate this implementation to the managed Coding Runtime. The stage assistant must read real files, test logs and immutable Artifacts before accepting the summary.
- Project paths are relative to the Project root; delivery paths are relative to the Invocation delivery root. Create all four files explicitly.
- Later stages read this frozen candidate. Any candidate change requires new verification, review and approval.
