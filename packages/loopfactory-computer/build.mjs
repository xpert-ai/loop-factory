import { build } from 'esbuild'
// Bundle only the side-effect-free LoopFactory registration helper. The host owns all runtime providers.
await build({ entryPoints: ['src/index.ts'], outfile: 'dist/index.js', bundle: true,
  format: 'esm', platform: 'node', target: 'node22', external: ['@xpert-ai/*', '@nestjs/*', 'reflect-metadata'] })
