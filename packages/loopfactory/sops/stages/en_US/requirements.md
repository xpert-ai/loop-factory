# Stage: Requirements and Acceptance Criteria

## Goal
Clarify the business request, scope and acceptance criteria so later stages have an immutable baseline.

## Inputs
- `requirement`: the original business requirement document from the subject.

## Required delivery files
- `requirements.md`: complete requirements, out-of-scope items, acceptance cases, verification commands and risks.
- `request.json`: the fixed business context for this request; it must not contain credentials.

## Instructions
1. Read and analyze the original request.
2. Extract the key capabilities and technical constraints.
3. Define explicit acceptance criteria.
4. Record the approved repository path, candidate directory, exact repository, `baseRef`, `baseSha`, `headRef` and non-empty `requiredChecks` (required CI check names). If these inputs are missing, report what is needed; do not guess the repository or silently skip CI.
5. Put the original request, constraints, expected inputs and outputs, and these fields into `request.json`. Requirement confirmation does not authorize remote writes; do not push, create a PR, merge, publish or deploy in this stage.
6. Delegate file generation through an ordinary Coding Runtime task, read the real files, and formally accept the original summary. Do not accept incomplete or invented authorization information.

## File contract
- Every node's `requirement` is the original document subject; pass stage files through immutable Artifact evidence from `previous`.
- Required files must exist in both the Project stage target and the Invocation delivery directory. Project paths are relative to the Project root; delivery paths are relative to the delivery root.
- The platform creates the `result` from formal summary acceptance and Artifact generation. Do not fabricate the evidence object.
