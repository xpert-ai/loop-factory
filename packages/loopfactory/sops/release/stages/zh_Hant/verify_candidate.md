# 核對已驗收的原始套件

1. 閱讀 `requirement`，確認唯一候選套件、來源 SOP 及其版本、原始執行與驗收紀錄。以 artifactId 和 versionId 開啟原始 Artifact。對照實際內容檢查 packageName 和 packageVersion，重新計算 sha256 和位元組數 size。禁止重新建置、封裝或替換候選套件。
2. 依來源 SOP 的要求核對每項結論對應的版本和摘要。要求平台正式接受時，讀取該版本的正式決定。任務摘要、建置日誌或測試報告均無法補足缺少的決定。證據缺漏、遭撤銷、含糊或不一致時保留診斷，停止並暫不接受原 summary。
3. 在 `candidate.json` 記錄上述六項識別資訊與不可變的證據參照。在 `acceptance.md` 逐項列出所需結論、來源和實際結果。禁止寫入目標。

將兩份檔案分別寫入指定的專案目標和本次 Invocation 交付目錄。核對兩處檔案和匯出的 Artifact 後才接受原 summary。證據不得包含憑證。
