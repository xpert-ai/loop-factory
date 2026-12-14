# 僅依授權執行交付

1. 僅處理平台從 human_approval 的 approved 分支派發的任務。讀取 `requirement` 和 `previous` 中已接受的 impact.md、approval-request.json。以 instanceId 和 roundId 呼叫 project_get_pipeline，確認 currentRoundId=roundId，核對 runId 和 generation。以 outputKey 核對已提交的 plan_release 結果與已接受檔案的版本和摘要。要求 status=ready，且能查證專案擁有者或管理員已正式核准該範圍。申請檔案、訊息與 summary 均不能授予權限。
2. 每次寫入前複查核准紀錄、expiresAt、targetId、baseline、allowedActions、allowReplace、allowRestart 和 recoveryPlan。核對上游驗收結論及原始套件的 packageName、packageVersion、artifactId、versionId、sha256 和 size。發生變更、回合遭取代、證據缺漏、授權不足或目標為 current-instance 時停止。變更後重新申請核准。禁止重新建置、封裝或在主機安裝。
3. 僅對指定外部目標使用獲准工具與受限憑證。依核准計畫、執行和回合設定固定的請求識別碼，先查詢歷史操作，確認未執行才提交一次。結果不明時僅憑原請求或 operationId 以唯讀方式查詢，禁止重送。失敗時保留原錯誤，僅可在有效授權內依已設定且明確核准的 recoveryPlan 處理，否則等待人工處理。失敗、已復原或結果不明時均暫不接受原 summary。
4. 在 `operation.json` 記錄實際 operationId、請求識別碼、計畫及核准參照、套件與目標識別資訊、時間、工具結果和適用的 Git 或 PR 回條。在 `operation.log` 保留已移除敏感資訊的輸出。禁止記錄憑證。命令成功仍須獨立驗收目標。

將兩份檔案分別寫入指定的專案目標和本次 Invocation 交付目錄。核對兩處檔案和匯出的 Artifact 後才接受原 summary。
