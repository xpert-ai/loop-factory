# Supply the pinned upstream tarball in the build context. No host CLI or user settings.
ARG RUNNER_IMAGE
FROM ${RUNNER_IMAGE}
ARG TARGETARCH
RUN --mount=type=bind,source=claude-code-linux-arm64-2.1.223.tgz,target=/tmp/claude.tgz,readonly \
    test "$TARGETARCH" = arm64 && test -d /opt/xpert-rootfs \
    && echo '29c49ec62bfbe995e5b1354a4c32d17101065d2c7722d5d0285cfa6a08d8c441  /tmp/claude.tgz' | sha256sum -c - \
    && dest=/opt/xpert-rootfs/opt/loopfactory-claude/2.1.223 \
    && test ! -e "$dest" && mkdir -p "$dest" \
    && tar -xzf /tmp/claude.tgz --no-same-owner --strip-components=1 -C "$dest" \
    && test "$(CI=true HOME=/tmp/claude-build "$dest/claude" --version)" = '2.1.223 (Claude Code)'
