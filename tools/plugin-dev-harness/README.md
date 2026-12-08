# Plugin development harness

A private development CLI for loading built Xpert plugins in a minimal Nest application context. Imported from `xpert-data`; see the root source provenance and this directory's MIT license.

## Build and run

Run from the LoopFactory repository with the Node and pnpm versions declared in the root package:

```sh
corepack pnpm --dir tools/plugin-dev-harness build
node tools/plugin-dev-harness/dist/index.js --workspace /absolute/path/to/plugin-workspace --plugin /absolute/path/to/plugin/dist/index.js
```

`--workspace` must contain a package.json and provide the plugin's runtime dependencies, including `@nestjs/core`. A package name can also be supplied to `--plugin`; the loader resolves the installed package or a matching workspace package and its built entry. Native ESM and CommonJS default exports are supported.

Optional flags:

- `--config /absolute/path/to/config.json`: merge the JSON object with plugin defaults and validate its declared schema before registration.
- `--verbose`: include debug logging.
- `--no-mocks`: disable the built-in host-service mocks. Supply actual dependencies or expect Nest to reject missing providers.

## What a successful run proves

The harness imports the plugin, validates configuration, registers its Nest module, invokes `onInit`, `onStart` and the module's `onPluginBootstrap`, then attempts `onPluginDestroy`, `onStop` and Nest context closure. Startup and cleanup errors produce a nonzero exit status. Cleanup continues after a shutdown failure, and the report retains both startup and shutdown failures.

Default mocks support dependency wiring for TypeORM, cache and SDK host services, including StrategyBus. Mock results are placeholders. A successful lifecycle check is not proof of database constraints, business permissions, queues, sandbox behavior, account login or a real task's completion.

The CLI runs trusted plugin code directly; it is not a security boundary. It does not create a Xpert server or provision external services. Use a prepared development workspace and avoid production credentials.

## Tests

```sh
corepack pnpm --dir tools/plugin-dev-harness test
corepack pnpm --dir tools/plugin-dev-harness typecheck
```

The tests spawn the built CLI with isolated temporary fixture plugins, covering exports, configuration, Nest injection and lifecycle failure propagation. Temporary fixtures are removed after each case; no database or platform account is used.
