# Stage: Independent Verification

## Goal
Independently test the frozen candidate against the requirements and acceptance criteria.

## Inputs
- `requirement`: the original subject; read `requirements.md` and `request.json` through prior evidence.
- `previous`: candidate Artifact evidence from `implement`.

## Required delivery files
- `verification-report.md`: verification method, real results, gaps and conclusion.
- `verification.json`: status=pass/failed/blocked, the same candidate identity and digest, exact references/hashes/byte counts for the four implementation Artifacts, and the original requirements reference.
- `verification-output.log`: actual commands, output and exit status.

## Instructions
1. Read the requirements and candidate evidence.
2. Verify the candidate archive, `candidate.json`, Project candidate directory, and implementation-stage copies against the accepted SHA-256 and byte counts. Any missing or mismatched location blocks the stage.
3. Delegate an independent Coding Runtime invocation. It must test the frozen candidate in an isolated directory and must not modify the candidate.
4. Check that the candidate is unchanged before and after testing. Accept the stage only when all requirements pass and the log is real.

## File contract
- Verification targets the same frozen candidate and cannot repair it.
- The report carries prior Artifact references and SHA-256 values.
- Independent verification is not execution-review certification. Failed or blocked results retain evidence and stop progression.
