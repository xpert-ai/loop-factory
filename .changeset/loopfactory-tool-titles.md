---
'@xpert-ai/plugin-loopfactory': patch
---

Add English and Chinese action titles for the project, SOP catalog, configuration preflight and pipeline run tools through `metadata.toolName`. Keep translations in packaged server-side locale catalogs and cover all bundled business tool titles through their middleware adapters.

Bundled tools with business parameters accept an optional top-level `changeSummary` of up to 240 characters after trimming. The host still prioritizes registered titles. The display text stays out of business requests and cannot replace required summaries. Tools with no parameters still take only `{}`.
