# 獨立驗收實際目標

1. 由不同於操作助理的驗收助理執行。讀取 `requirement`、`previous` 中已接受的 operation.json、operation.log 及其參照的計畫和核准紀錄。核對不可變的 Artifact 參照、摘要和位元組數，確認 operationId 對應獲准的 runId、roundId、targetId 和候選套件且操作成功。禁止重複操作。
2. 獨立查詢實際目標，核對已安裝的 packageName、packageVersion 和 sha256 與核准的原始套件一致。逐項執行獲准的 requiredChecks。在 `verification.json` 記錄預期與實際結果、時間、識別資訊、operationId 及證據參照。在 `verification.log` 儲存移除敏感資訊的原始紀錄。僅所有檢查均已執行且通過時記錄 status=pass。檢查清單為空、略過、證據過期、無法驗證或不符時均不得通過。
3. 失敗時保留原始結果，暫不接受原 summary。驗收助理不得安裝或自行回復舊版。複查授權、觸發條件和範圍後，僅可交由目標已設定且明確核准的 recoveryPlan 所指定的機制復原。否則等待人工處理。另行記錄實際復原結果，復原成功仍視為交付失敗。

將兩份檔案分別寫入指定的專案目標和本次 Invocation 交付目錄。核對兩處檔案和匯出的 Artifact 後才接受原 summary。
