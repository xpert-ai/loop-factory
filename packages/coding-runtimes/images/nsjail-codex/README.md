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

### Optional HTTPS streaming for device login

When WebSocket upgrades repeatedly stall, set the Runtime plugin's `executable`
to `/opt/loopfactory-cli/0.174.0/codex-https` on a Runner containing this layer.
The standard executable remains available at the path above. The launcher
uses the CLI's authenticated Responses endpoint and disables WebSocket
upgrades for device-login executions. It allows one HTTP request retry,
four stream retries and a 90-second stream idle interval. These limits apply
to recoverable errors within each model call. Connection setup, service queues and the
overall sandbox time limit are separate. Login, API key jobs and custom
`OPENAI_BASE_URL` jobs go directly to the original CLI.

For a signed-in model that supports the extra-high reasoning effort, choose
`/opt/loopfactory-cli/0.174.0/codex-https-xhigh` as the executable. It adds
`model_reasoning_effort="xhigh"` to HTTPS jobs. Keep the model name in the
separate `model` setting. Select `codex-https` for the model's default effort.

Check the execution log for the reason following a reconnect. On a capacity
error, use the existing `model` setting to select a model available to the
signed-in account. The bundled offline list alone cannot confirm access.
Check TLS from inside the jail with an unauthenticated request. A quick 401
confirms connectivity only. Keep the jail's public network policy intact.
Never redirect authentication to a test endpoint.

Wait for active invocations to settle before changing the image. Verify a
fresh execution through handoff and candidate sealing. To roll back, select
the original executable and restore the previous model setting before
reverting the image. Preserve earlier execution receipts.

Sources: [official npm artifact](https://registry.npmjs.org/@openai/codex/-/codex-0.174.0-linux-arm64.tgz),
[Codex 0.174.0 source](https://github.com/openai/codex/tree/rust-v0.174.0).
