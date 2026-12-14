# 驗證實際互動、請求與視覺呈現

獨立驗證人員委派具備瀏覽器能力的新 Coding Invocation。依 `previous` 從 preview.json 找到 candidate.json 與 acceptance.json，核對 Artifact 版本、SHA-256 與位元組數。測試前後均在實際預覽中核實 previewId、headSha、archiveSha256、buildSha256 與 expiresAt。

- `browser.json` 記錄這些識別碼、輸入 Artifact 引用、瀏覽器版本與各 caseId 在各檢視區的結果。開啟實際路由，執行點選、輸入及送出，核對預期與實際畫面狀態、錯誤及副作用。依約定的視覺參照檢查版面、溢位、裁切與遮擋，說明差異。
- `network.log` 依 caseId 記錄實際請求方法、去識別化路徑、狀態與回應驗證結果，預期無請求時也須核實。排除憑證、隱私內容與簽署連結。
- `screenshots.zip` 依 caseId、狀態與檢視區索引操作前後已去識別化的螢幕擷取畫面。

只有截圖無法通過。瀏覽器無法使用、預覽失效、略過案例、異常請求、未處理錯誤或未經確認的差異均須暫停驗收。要求案例非空且 status=pass。將三份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。禁止修改候選版本。
