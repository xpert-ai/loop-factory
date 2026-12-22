# Dashboard, notifications and delivery files

[中文](../zh-CN/dashboard-events.md) · [English](../en/dashboard-events.md) · [Index](index.md)

Delivery files updated on 2026-12-14.

## Create a project from an SOP

In Xpert Desktop, select **+** under **Projects** and choose the coding project type in Coding Workbench. Alternatively, open **Coding SOPs** in the dashboard and select **Use this SOP** to preselect the project type and workflow. The dashboard shows the built-in catalog when there are no readable projects.

1. Enter a name, an optional goal and the management mode. Choose a personal or organization installation if both are available.
2. Choose the initial SOP. Select a template when several are available. Expand the role list to check automatic assignments and choose between multiple candidates. Use **Advanced pipeline settings** to adjust the template parameters.
3. Select **Create and configure project**. Send a request in the indicated assistant's conversation when ready to start. Select **Skip pipeline setup** to create the project alone.

The picker supports local package delivery, coding project delivery, pull request review, local Git review and software delivery. Other file-based templates remain available for configuration in existing projects. If an entry or a role is unavailable, check the published assistants and appointments for the selected installation.

Pull request and local Git review templates 1.2.0 use separate correctness, security and findings verification roles. Lightweight pull request review only needs the correctness reviewer. Software delivery 1.3.0 uses dedicated developer and reviewer roles. After upgrading, check appointments in the target installation and confirm configuration before using the new versions.

## Project dashboard

Members select a readable project and a 7/30/90-day range to view instance counts, nodes awaiting people, running work nodes and terminal execution success rate. Metrics come from the authorized host snapshot, not paginated rows. No samples means unavailable. Charts include numeric tables and support English/Chinese, themes, density and narrow screens.

Run links open the exact project and instance in native Pipeline; execution links locate the correct conversation and execution. Historical rounds are read-only and do not infer historical owners from current configuration. The dashboard only reads and navigates. Permission failures clear old data; partial failures remain visible.

## Original-chat updates and account notifications

The paired P8 host records run origin and durable lifecycle facts. End, blocked and failure events reach the original assistant as `pipeline_event` context. The Agent chooses whether to inspect current state and present results; events neither prescribe a tool sequence nor grant new execution authority.

Account notifications are independent of original-chat consumption. Links return to the authorized project and original thread; marking a notification read does not change Pipeline state. LoopFactory provides cards and a read-only View for sealed delivery files. Downloads recheck access, size and digest without exporting again.

If reading a notification fails in Bosi, select the same item again in the notification list. On the web, choose **Retry** if prompted, then open the original notification. Confirm the project and conversation after reconnecting. There is no need to restart the pipeline.

## Downloading files from chat

Download a file from the delivery card in the original conversation, or select **Open** for the full list. The workbench shows up to 20 files per page with their relative paths, types and byte counts. Expand **Delivery summary** to read the report or **SHA-256** under a file to see its sealed digest. Use the paths to identify files with the same name and save them to separate directories.

The workbench supports English, Simplified Chinese and Traditional Chinese. The server checks project access and file contents for each download. The workbench also checks the received size and SHA-256 before saving. If validation fails, refresh the list and check access and the original file. Refreshing and downloading do not repeat the export. Formal acceptance requires a separate decision.

When the workbench requests a download, a reminder appears below the file name. A browser can cancel the save even after the content request returns HTTP 200. Check your download history or destination folder to confirm the file was saved. If the download was canceled, select **Download** again for the same file. If an embedded browser keeps canceling downloads, open the original conversation in your usual browser and retry.

When a member leaves the project, existing download links, previews and range requests stop working even if the file list is still open. If the member rejoins, unexpired links work again while the file session remains open. After that session closes, reopen the list to request another download.

The download API returns 404 for a missing file or receipt and 409 when the content differs from the sealed record. If one file changes, you can still download the other intact files. If the receipt changes, the entire list and its downloads become unavailable. Restore the original bytes before retrying.

## Validation scope

Local checks covered dashboard navigation, historical rounds, budget rejection, failure and cancellation notifications, and recovery without duplicate event consumption after restart. One completed delivery displayed seven files automatically in the original chat.

Chrome, Firefox, WebKit and a local macOS build of Bosi each saved all seven files from both the chat card and the workbench. Every set matched the receipt by name, size and SHA-256. All six tests passed with each restored set.

The earlier download cancellation in the Codex embedded browser still needs a retest. Desktop coverage is limited to the local build above. Consumer failure, access revocation and busy, paused or terminated threads mainly have automated coverage. The host must support Xpert P8 events and notifications.

## Related source and guides

- [Dashboard](../../../packages/loopfactory/src/dashboard.ts)
- [Navigation](../../../packages/loopfactory/src/navigation.ts)
- [Delivery files](../../../packages/coding-project/src/file-delivery/delivery-view.ts)
- [Download checks](../../../packages/coding-project/remote-components/delivery-files/src/download.ts)
- [Local package delivery](package-delivery.md)
