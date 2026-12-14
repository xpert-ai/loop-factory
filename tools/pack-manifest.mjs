// pnpm resolves workspace versions concurrently. Sort only dependency maps, since
// key order in conditional exports affects which entry point Node will load.
export const hooks = {
  beforePacking(manifest) {
    for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
      const deps = manifest[field]
      if (deps) manifest[field] = Object.fromEntries(Object.keys(deps).sort().map(name => [name, deps[name]]))
    }
    return manifest
  }
}
