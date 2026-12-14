# Clarify the design brief

Read the original `requirement` and authorized background documents. Ask the requester only about unresolved decisions that affect scope, feasibility or acceptance. Do not infer permission to implement the design.

- `requirements.md` records the source version, goals, constraints, exclusions, assumptions and a stable requirement ID for each measurable acceptance criterion.
- `open-questions.json` records each question, its impact and the source of any answer. Set status=needs_information while a blocking question remains. Set status=ready only when the criteria are testable and all blockers are resolved.

Delegate a document-only Coding Invocation. Write both files to the planned Project targets and the Invocation handoff directory. Verify both copies and exported Artifacts. When blocked, retain the findings, request clarification and leave the original summary unaccepted. Only accept that summary when ready. Do not change code or start development.
