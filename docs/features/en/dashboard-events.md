# Dashboard, notifications and delivery files

[中文](../zh-CN/dashboard-events.md) · [English](../en/dashboard-events.md) · [Index](index.md)

Reviewed on 2026-12-09. Acceptance statements refer to existing records; this documentation review did not rerun business acceptance.

## Project dashboard

Members select a readable project and a 7/30/90-day range to view instance counts, nodes awaiting people, running work nodes and terminal execution success rate. Metrics come from the authorized host snapshot, not paginated rows. No samples means unavailable. Charts include numeric tables and support English/Chinese, themes, density and narrow screens.

Run links open the exact project and instance in native Pipeline; execution links locate the correct conversation and execution. Historical rounds are read-only and do not infer historical owners from current configuration. The dashboard only reads and navigates. Permission failures clear old data; partial failures remain visible.

## Original-chat updates and account notifications

The paired P8 host records run origin and durable lifecycle facts. End, blocked and failure events reach the original assistant as `pipeline_event` context. The Agent chooses whether to inspect current state and present results; events neither prescribe a tool sequence nor grant new execution authority.

Account notifications are independent of original-chat consumption. Links return to the authorized project and original thread; marking a notification read does not change Pipeline state. LoopFactory provides cards and a read-only View for sealed delivery files. Downloads recheck access, size and digest without exporting again.

## Validation scope

Local records cover dashboard navigation and historical rounds. A real P8 success presented seven files in the original chat without a follow-up question. Authorized content retrieval matched the sealed package hash; six tests passed after restoring downloaded source. Additional runs covered budget rejection, failure, cancellation and no repeat consumption after restart.

Saving an attachment into the embedded browser's download directory did not succeed and is not accepted. Desktop coverage is isolated tests/builds, not native-installer click-through. Consumer failure, revocation and busy/paused/terminated threads mainly have automated coverage. Generic P8 capabilities belong to Xpert; installing LoopFactory alone does not establish host support.

## Source and acceptance evidence

- [Dashboard](../../../packages/loopfactory/src/dashboard.ts)
- [Navigation](../../../packages/loopfactory/src/navigation.ts)
- [Delivery files](../../../packages/coding-project/src/file-delivery/delivery-view.ts)
- [Dashboard acceptance](../../../docs/product-design/features/project-dashboard.md)
- [P8 acceptance](../../../docs/acceptance/p8-events-20261209.md)
