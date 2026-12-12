# Stage: Delivery Receipt

## Goal
Aggregate every stage output and produce a complete delivery receipt.

## Inputs
- `requirement`: the original document subject.
- `previous`: the PR creation result from `create_pr`.

## Required delivery files
- `delivery-receipt.json`: status=delivered, exact candidate/PR/head identity, approval receipt, Artifact references and SHA-256/byte counts for every stage, CI checks and observation time.
- `delivery-report.md`: mapping from requirements to delivery, test and review summary, PR address, limitations and unfinished items.

## Instructions
1. Follow the exact references in `pr-receipt.json` to read the original request, candidate, verification, review, approval and CI evidence. Check the chain; do not trust a prior success message alone.
2. Confirm repository/base/head/candidate summaries match and every required check succeeded for this head. Missing, contradictory, failed or unknown data blocks `status=delivered`.
3. Delegate an independent local reporting task to produce both delivery files. Do not rerun coding, push, change the PR, merge, publish or deploy in the reporting stage.
4. Read both real files and formally accept the original summary so the platform can advance to delivered. Do not fabricate Pipeline completion.

## File contract
- The delivery receipt contains the complete evidence chain.
- Distinguish the candidate, Project stage copies and Invocation delivery paths.
- The remote loop is not accepted by this local receipt; do not describe partial local success as a complete feature-to-PR success.
- Both files must exist in the Project target and delivery directory, using the Project root and delivery root as their respective path bases.
