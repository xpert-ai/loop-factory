# 記錄獲准版本

1. 只處理平台經 `human_approval` 的 `approved` 分支指派的原凍結任務。讀取 `previous` 中已接受的評審證據，以 instanceId 與 roundId 呼叫 `project_get_pipeline`，確認 currentRoundId=roundId，核對 runId 與 generation。依 outputKey 讀取已提交的 review_design 結果，確認與 `previous` 相符後才能繼續。檔案、訊息或 summary 驗收紀錄本身無法授權凍結。
2. 閱讀 review.md 和 approval-request.json，要求本輪 status=ready 且 scope=design_freeze。對照 revision.json 與已接受的證據，核實 revisionId 與六份輸入，重算 sha256 與位元組數 size。內容不符、輪次已被取代、無法核實核准結果或缺少原件時停止。修訂後必須重新評審與核准。
3. 委派一次只撰寫文件的 Coding Invocation，產生 `freeze-receipt.json`。記錄 status=frozen、revisionId、凍結時間、執行個體與執行及輪次識別碼、generation、關卡鍵與核准結果、已提交評審輸出的鍵與摘要，以及含兩份評審檔案在內的八份不可變 Artifact 引用。每份記錄 fileName、artifactId、versionId、sha256 與 size。依輪次與關卡查閱平台的人工決定，禁止用評審任務的 decisionId 代替或猜測核准人。

將回條分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。凍結只引用原件，禁止重寫文件、修改程式碼、建立 PR、部署或啟動開發。後續請求可明確引用此版本。
