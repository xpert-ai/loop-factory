# Optional Claude Code layer for NsJail

This recipe adds Claude Code 2.1.223 for Linux ARM64 to a trusted Xpert runner with a compatible glibc root filesystem at `/opt/xpert-rootfs`. Start with a runner that already includes Codex if both CLIs will be used. The plugin package contains no CLI binary.

## Build

Run from this directory with `RUNNER_IMAGE` set to your trusted, pinned runner image. Use a private build directory and review the upstream terms before using the CLI. The Dockerfile checks the package digest and CLI version. Only the download step requires outbound network access when the base image is present locally.

```sh
set -eu
: "${RUNNER_IMAGE:?Set RUNNER_IMAGE to your local base image}"
context="$(mktemp -d)"
cp Dockerfile "$context/"
archive=claude-code-linux-arm64-2.1.223.tgz
curl -fsSL "https://registry.npmjs.org/@anthropic-ai/claude-code-linux-arm64/-/$archive" -o "$context/$archive"
docker build --network none --platform linux/arm64 \
  --build-arg RUNNER_IMAGE="$RUNNER_IMAGE" -t loopfactory-claude-local:2.1.223 "$context"
```

The build creates a separate image. Select it in the runner deployment and verify the CLI path, writable temporary storage and authorized network access inside the jail before enabling the provider.

## Configure

1. Set `runtimes.enabled` and `runtimes.claudeEnabled` to true. Claude is off by default. The default `claudeExecutable` is `/opt/loopfactory-claude/2.1.223/claude` inside the jail. An explicit `claudeModel` is optional. `proxyUrl` and `timeoutSeconds` are shared. Codex settings for `baseUrl`, `model` and `executable` apply only to Codex.
2. In **Coding Agent accounts**, select Claude Code, add an account and save its Anthropic API key. Choose a default for Claude. This provider has no device login or OAuth session. See [account setup](../../README.md#account-setup-and-reuse) for the server encryption key.
3. Select the authorized `loopfactory-claude` / `claude-sandbox` runtime for a project. The provider reads the task on stdin and runs the [CLI](https://code.claude.com/docs/en/cli-reference) with `--bare`, an isolated home and the Read, Edit and Bash tools. It imports the key from a private attachment into `ANTHROPIC_API_KEY`. Child processes can access it. Run only trusted workloads within the sandbox's file and network policy.
4. Verify the invocation's `report.md` and `result.json`. A zero exit status alone is insufficient. A missing account or failed launch does not cause a switch to Codex.

## Run the optional integration test

From the repository root, after building the trusted local image above and installing the workspace dependencies, run

```sh
corepack pnpm --filter @loopfactory/runtimes run build
export LOOPFACTORY_NSJAIL_IMAGE="$(docker image inspect --format '{{.Id}}' loopfactory-claude-local:2.1.223)"
corepack pnpm --filter @loopfactory/runtimes run test:claude:nsjail
```

Use a local Linux ARM64 Docker engine with cgroup v2 and a compatible Runner. The test starts a **privileged container with the host cgroup namespace**. Only use a verified image on a trusted development machine. The script requires a full local image ID, disables external networking, uses a temporary workspace and opens no host ports. It is excluded from ordinary workspace tests.

A test adapter connects the compiled provider to the Runner. The real CLI calls a simulated Messages endpoint on its own loopback interface using a synthetic key. Each case discards the launch acknowledgement and reloads the provider from a serialized checkpoint. It checks cancellation during a request, rejection of a zero exit without a report, successful file handoff, report recovery and release of private attachments. The final case removes the disposable runtime during an active request. The adapter maps missing process observations to `unknown`. The test checks that repeated cancellation preserves the reservation and never restarts the CLI.

The delivery case drops a simulated Artifact commit response, changes a real sandbox file, checks rejection and restores the original bytes before retrying. It uses an in-memory Artifact store. Xpert host authorization, live Anthropic access and platform Artifact storage remain outside this test.
