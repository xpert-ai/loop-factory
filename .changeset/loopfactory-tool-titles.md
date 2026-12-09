---
'@xpert-ai/plugin-loopfactory': patch
---

Add English and Chinese action titles for the project, SOP catalog, configuration preflight and pipeline run tools through `metadata.toolName`. Keep translations in packaged server-side locale catalogs and cover all bundled business tool titles through their middleware adapters.

The read-only catalog tools do not add `changeSummary`; the current host prioritizes registered titles, and existing business tools already provide action titles or summary fields. Machine names, tool inputs and business behavior remain unchanged. Previously stored tool events retain their original presentation.
