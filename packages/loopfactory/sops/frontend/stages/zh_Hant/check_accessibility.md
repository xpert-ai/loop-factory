# 檢查無障礙與迴歸測試

讀取 `previous`，核對已接受的 browser.json、screenshots.zip 與 network.log 的 Artifact 版本、SHA-256 與位元組數，要求 status=pass。依引用讀取 acceptance.json 與 preview.json。核實目前預覽的 previewId、headSha、archiveSha256、buildSha256 與有效期限。委派獨立的驗證 Invocation，不修改候選版本。

- `accessibility.json` 記錄上述識別碼、瀏覽器證據引用與各 caseId 結果。僅用鍵盤走完主要流程，檢查焦點順序與可見性、對話方塊焦點移入與返回、角色、無障礙名稱、錯誤播報、對比度，以及放大與窄螢幕時的重排。記錄方法、觀察與失敗項目。不能僅憑自動掃描判定符合標準。
- `regression.log` 記錄約定的相關路徑、操作、預期與實際結果，以及適用的命令與結束碼。

兩組案例均須非空且 status=pass，任何必測項目缺漏、略過、失敗或結論不明均須停止。預覽無法存取或版本變更時停止。將兩份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。
