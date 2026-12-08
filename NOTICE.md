# Imported source

The root LICENSE is preserved from the existing LoopFactory repository. Imported
packages retain their upstream licenses; the root license does not relicense them.

| Directory | Upstream | License |
| --- | --- | --- |
| packages/software-delivery | xpert-plugins/community/apps/software-delivery | AGPL-3.0 |
| packages/code-review | xpert-plugins/xpertai/apps/code-review | Upstream LICENSE, AGPL-3.0 |
| packages/coding-project | xpert/packages/plugins/coding-project | AGPL-3.0 |
| packages/shadcn-ui | xpert-plugins/packages/shadcn-ui | AGPL-3.0 |
| tools/plugin-dev-harness | xpert-data/tools/plugin-dev-harness | MIT |
| tools/check-plugin-metadata.mjs, tools/packages.mjs, tools/verify-archives.mjs | xpert-data | MIT |
| packages/loopfactory, packages/coding-runtimes | New LoopFactory implementation | MIT |

Exact source revisions and per-directory commit histories are recorded in
[docs/migration/sources.json](docs/migration/sources.json). This initial import
preserves source snapshots and traceability; it does not rewrite either upstream's
Git history or transfer package publication ownership. Private packages remain
private. Local tarball creation is independent of npm publication.

Release automation in tools/release.mjs, tools/publish.mjs and tools/release.test.mjs is adapted from xpert-ai/xpert-data, Copyright (c) 2026 XpertAI, under the MIT license reproduced in the root LICENSE.
