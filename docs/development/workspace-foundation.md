# Workspace foundation

The foundation contains the shared UI library and a development-only plugin lifecycle harness. It can be installed and built without a Xpert source checkout, running host, database, CLI account or local SDK archive. Runtime and scenario packages have their own host requirements and release checks.

Use Node.js 22.14 or later and the exact pnpm version recorded in the root `packageManager` field. This repository uses pnpm workspaces and native recursive scripts in dependency order with one package at a time. Root test and typecheck commands build the workspace first; recursive scripts exclude the root package. Invoke pnpm through Corepack, including from package directories:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build
corepack pnpm typecheck
corepack pnpm test
```

The committed lockfile is part of each reviewed workspace state. During staged imports, the Git index may contain only the foundation importers while the working tree already contains additional plugins. Run clean-checkout verification against the reviewed index/commit; do not replace the full working-tree lockfile with the staged subset.

## Shared UI

`packages/shadcn-ui` provides the shared React/Radix components, compiled CSS, theme variables and per-View localization. It retains the imported package identity and AGPL-3.0 license. Build before consuming its `dist` exports. The TypeScript checks and Vite build validate compilation and package exports; they are not browser interaction or visual acceptance.

## Plugin lifecycle harness

`tools/plugin-dev-harness` is a private MIT-licensed development utility. Its CLI loads built plugin exports and checks configuration, Nest initialization and plugin lifecycle hooks. TypeORM, permissions and other host dependencies can be mocked for import/lifecycle checks. Such mocks do not verify database behavior, authorization, sandbox isolation or business execution.

The CLI executes trusted plugin code in the current Node process; it is not a sandbox. It does not start the Xpert server or supply account credentials. Follow the harness README for invocation and `--no-mocks` behavior. Lifecycle and shutdown failures produce a nonzero exit status; cleanup errors do not suppress the original startup failure.

## Provenance and generated files

See `NOTICE.md`, `docs/migration/sources.json`, the imported history files and each package's LICENSE. The root license does not relicense imported packages. Source imports preserve package identity; this work does not publish npm packages or transfer publication ownership.

Dependencies, generated `dist`, test coverage, environment files and local artifacts are ignored. The foundation contains no generated SDK archive. The full workspace uses paired Contracts/SDK archives built from the immutable upstream commit in `tools/host-sdk-source.json`; run `tools/prepare-host-sdk.mjs` against a separate clean checkout before installation. CI follows the same build and lockfile integrity checks. A successful foundation build alone does not establish host compatibility.
