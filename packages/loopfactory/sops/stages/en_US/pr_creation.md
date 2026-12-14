# Stage: Create PR and Check CI

## Goal
After human authorization, create or update the PR and check its CI status.

## Inputs
- `requirement`: the original subject.
- `previous`: the review report and `approval-request.json` from `review_code`.

## Required delivery files
- `pr-receipt.json`: the real repository, PR number/URL, base/head references and SHAs, candidate summary, approval receipt reference, original evidence chain and remote operation result.
- `ci-report.json`: non-empty requiredChecks for the same headSha, including each check name, state, conclusion, real run/check ID/URL and query time.
- `pr-report.md`: actual actions, check results and unfinished items.

## Instructions
1. Read the accepted `approval-request.json` with status=ready and verify the original request, candidate and verification evidence. Query the current `human_approval` node and pass its real approved receipt and exact scope to the stage assistant. An unavailable or expired receipt blocks the stage.
2. Approval must match this run, request and frozen candidate. Any repository, base, head or candidate change requires new verification, review and approval.
3. Delegate to a Runtime with the approved repository credentials and real GitHub/CI capability. Credentials come only from authorized configuration; never write or request tokens.
4. Verify local and remote identities, perform only the approved non-forced push and confirm the remote head equals headSha. Reuse a matching PR. Create one only when none exists. Reconcile an uncertain write with the remote before any retry.
5. Require completed/success for each required check on this headSha. Pending, failed, missing, unknown, cancelled, skipped, ambiguous or empty checks block delivery.
6. Recheck the PR base/head and CI immediately before accepting the summary. The receipt is a point-in-time fact, not a future guarantee.

## File contract
- Push or PR creation requires the exact repository, base, head, candidate and human approval.
- Do not merge, publish npm or deploy.
- Write all three files to both the Project target and Invocation delivery directory.
