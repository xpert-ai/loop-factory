# Stage: Code Review

## Goal
Independently review the verified candidate and record the review conclusion.

## Inputs
- `requirement`: the original subject and the original requirements file located through prior evidence.
- `previous`: the verification report from `verify`.

## Required delivery files
- `review-report.md`: independent findings, impact, evidence and blocking status.
- `approval-request.json`: status=ready/failed/blocked, repository/baseRef/baseSha/headRef/headSha, archiveSha256, non-empty requiredChecks, original requirement/candidate/verification Artifact references and summaries, review result, and a request limited to push and create/update the specified PR.

## Instructions
1. Read `verification.json` and require status=pass. Locate the full candidate and original requirements through exact Artifact references and verify their hashes.
2. Delegate a Coding Runtime invocation independent from implementation and verification to review correctness, security and regression risk. It must not modify the candidate.
3. Blocking findings, missing files or unknown results produce a real diagnostic and prevent acceptance. Changes require a new candidate, verification and review.
4. When all checks pass, create the approval request with the exact target, candidate, evidence and requiredChecks. Include the PR title/body, existing PR number if any, and allowed actions. Do not include merge, publish or deployment by default.

## File contract
- Review is independent of implementation and verification.
- `approval-request.json` is a request, not authorization. Authorization comes only from the native human_gate decision for the current run.
- Write both files to the Project stage target and Invocation delivery directory and verify their accepted contents.
