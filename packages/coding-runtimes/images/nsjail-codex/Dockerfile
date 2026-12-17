# Extend an operator-selected generic Runner; no scheduler or Coding logic is added to NsJail.
ARG RUNNER_IMAGE
FROM ${RUNNER_IMAGE}
ARG TARGETARCH
ADD --checksum=sha256:f31e3687226ad881b746dae00d8398c00883c694c69b5f8672bcf1ef0534b4f2 https://registry.npmjs.org/@openai/codex/-/codex-0.174.0-linux-arm64.tgz /tmp/loopfactory-codex.tgz
RUN test "${TARGETARCH}" = arm64 \
    && test -d /opt/xpert-rootfs \
    && test ! -e /opt/xpert-rootfs/opt/loopfactory-cli/0.174.0 \
    && mkdir -p /opt/xpert-rootfs/opt/loopfactory-cli/0.174.0 \
    && tar -xzf /tmp/loopfactory-codex.tgz --strip-components=1 -C /opt/xpert-rootfs/opt/loopfactory-cli/0.174.0 \
    && test "$(CODEX_HOME=/tmp/loopfactory-build-home /opt/xpert-rootfs/opt/loopfactory-cli/0.174.0/vendor/aarch64-unknown-linux-musl/bin/codex --version)" = "codex-cli 0.174.0" \
    && rm -rf /tmp/loopfactory-build-home /tmp/loopfactory-codex.tgz
COPY --chmod=0555 codex-https /opt/xpert-rootfs/opt/loopfactory-cli/0.174.0/codex-https
COPY --chmod=0555 codex-https /opt/xpert-rootfs/opt/loopfactory-cli/0.174.0/codex-https-xhigh
