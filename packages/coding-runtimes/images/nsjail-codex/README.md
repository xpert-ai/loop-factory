# Codex layer for a generic NsJail Runner

This preview recipe installs the official Linux ARM64 Codex 0.174.0 archive in
the Runner's generic `/opt/xpert-rootfs`. It includes the adjacent code-mode host,
resources, package metadata, and bundled notices. The download is fixed by SHA-256;
it does not use `latest` or run an npm lifecycle script. Codex retains its upstream
Apache-2.0 license and bundled dependency notices. This recipe does not install an
account, copy a credential, alter NsJail policy, or change resource limits.

Build from this directory against an existing, trusted **clean** Runner image:

```sh
docker build --platform linux/arm64 \
  --build-arg RUNNER_IMAGE=your-runner@sha256:YOUR_VERIFIED_DIGEST \
  -t loopfactory-codex:0.174.0-arm64 .
```

For local development a recorded image ID/tag can replace the digest. The base
must provide the current generic NsJail protocol, Python Runner and rootfs. A base
that already has this CLI directory is rejected rather than overwritten. AMD64
is intentionally unsupported by this recipe until its artifact and full runtime
acceptance are verified. A successful build checks the executable version only.

Configure the Runtime plugin's `executable` to:

```text
/opt/loopfactory-cli/0.174.0/vendor/aarch64-unknown-linux-musl/bin/codex
```

Before activating the image, verify a real jail's tool execution, private-network
denial, read-only root, cgroup memory ceiling and descendant termination. The V8
code-mode host reserves a large virtual address region: this version failed under
the local 4 GiB address-space limit. The separately approved local 2 TiB address
limit works with actual memory still capped at 2 GiB. This is an environment-specific
compatibility result, not a new global default or a recommendation to disable limits.

Keep `/tmp` writable, bounded and private per jail process for the plugin's HOME,
CODEX_HOME and separate TMPDIR. Do not place Codex state in the 4 MiB `/run` mount.
Complete account device authorization only after the tool preflight passes. Never
bake account tokens or the Runner control token into an image. Existing containers,
active work and durable control records need a reviewed rollout/rollback path;
building this layer does not authorize replacing a running shared Runner.

Sources: [official npm artifact](https://registry.npmjs.org/@openai/codex/-/codex-0.174.0-linux-arm64.tgz),
[Codex 0.174.0 source](https://github.com/openai/codex/tree/rust-v0.174.0).
