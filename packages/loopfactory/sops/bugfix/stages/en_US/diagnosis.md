# Identify the root cause and affected code

Read the original report and the reproduce_failure report, failure-evidence.json and log from `previous`. Check the same baseSha, caseId, testSha256 and failure signature. Require `reproduced` evidence.

1. Trace the failing code on the frozen baseline. Test hypotheses with focused experiments, logs and source inspection. Rule out environmental and unrelated failures without changing the baseline.
2. Identify the cause, minimum change, affected callers and related regression cases. Preserve the diagnosis and stop if evidence is insufficient. Request separate approval for additional scope.

## Deliverables

- `root-cause-analysis.md` records observations, code locations, evidence, conclusions and impact.
- `diagnosis.json` records baseSha, caseId, testSha256, cause, bounds, a nonempty list of regression cases and expectations, and references, SHA-256 and byte counts for all reproduction Artifacts.

Write both files to the Project stage target and this Invocation's delivery directory. Verify them before accepting the original summary. Do not write to remotes.
