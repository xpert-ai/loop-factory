# 寫入 GitHub 前複核已核准的預覽

1. 讀取 `requirement` 與 `previous` 中的 review-report.md、approval-request.json，核對已接受的 Artifact 引用、SHA-256 與位元組數。要求 status=ready，並核實 `human_approval` 的正式 approved 決定對應本次 runId、roundId、已評審的預覽與 PR 範圍。請求檔案或聊天訊息不授予寫入權限。
2. 每次遠端寫入前重新開啟受控預覽。逐項核對獲准的 previewId、buildSha256、expiresAt、headSha 與 archiveSha256，檢查 repository、baseRef、baseSha、headRef 與目前遠端 head。無法存取、過期、遭替換或證據不符時停止。重新建置後再次驗證、審查並申請核准。候選版本變更還須重新建置預覽。
3. 僅委派具備已授權 GitHub 與 CI 能力的 Runtime。使用已設定的憑證，不記錄憑證。非強制推送後核實遠端 head 等於 headSha，沿用相符的 PR，確認不存在才建立。寫入結果不明時先查詢原操作再決定是否重試。禁止合併、發布或部署。
4. 複核 PR 的 base 與 head，檢查 headSha 對應的非空 requiredChecks，要求全部 completed/success。等待、略過、失敗、缺漏、取消、歧義或未知結果均須暫停交付。

`pr-receipt.json` 記錄實際 PR 編號、網址、儲存庫、base 與 head 識別碼、核准與預覽引用、證據鏈及寫入結果。`ci-report.json` 記錄 headSha、requiredChecks、檢查編號、網址、狀態、結論與觀察時間。`pr-report.md` 彙整操作與限制。將三份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。
