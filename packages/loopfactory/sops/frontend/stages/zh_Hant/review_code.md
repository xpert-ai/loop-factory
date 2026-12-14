# 審查程式碼並請求人工預覽

讀取 `requirement` 與 `previous` 中的 accessibility.json、regression.log。依 browser.json、network.log、screenshots.zip、preview.json、候選版本與 acceptance.json 逐一核對已接受的 Artifact 版本、SHA-256 及大小。要求 status=pass 且涵蓋所有 caseId。對照實際預覽核實 previewId、buildSha256、headSha、archiveSha256 與 expiresAt。

- 委派獨立於實作與驗證的 Coding Invocation，檢查 baseSha 到 headSha 的實際差異。在 `review-report.md` 中記錄範圍、行為、無障礙、安全性、資料外洩、迴歸與證據缺口等發現。禁止修改候選版本。
- 僅在沒有阻礙時產生 `approval-request.json`，記錄 status=ready、runId、roundId、repository、baseRef、baseSha、headRef、headSha、archiveSha256、previewId、buildSha256、expiresAt、安全的預覽連結、主要複驗步驟、證據引用與摘要、非空的 requiredChecks、PR 標題與內文及既有編號。

請專案擁有者或管理員開啟此預覽，核對主要流程，明確授權本次非強制推送及建立或更新指定 PR。請求本身不授予權限。預覽無法使用或證據衝突時停止。將兩份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。
