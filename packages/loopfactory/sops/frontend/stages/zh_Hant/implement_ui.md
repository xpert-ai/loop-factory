# 實作頁面並封存候選版本

讀取 `requirement`，依 `previous` 找到 pages.md 與 acceptance.json，核對已接受的 Artifact 版本、SHA-256 與位元組數。委派受管的 Coding Invocation，在 baseSha 的獨立工作區完成實作與測試。保留既有工作，各 caseId 的預期結果不得變更。

- `candidate.tar.gz` 包含已核實之本機提交的原始碼、測試、相依套件鎖定檔與重現說明，排除敏感資訊、快取、套件目錄與 Git 中繼資料。
- `candidate.json` 記錄 repository、baseRef、baseSha、headRef、實際且非空的 headSha、archiveSha256、檔案清單、建置命令、requiredChecks 與兩份輸入的 Artifact 引用、摘要及大小。確認封存檔對應此提交。
- `test-output.log` 記錄命令、測試結果與結束碼，移除敏感值。

將所有檔案分別寫入指定的專案目標與本次 Invocation 交付目錄，核對兩處的檔案與匯出的 Artifact。識別碼缺漏、範圍變更、檢查失敗或略過時不接受原 summary。禁止推送或建立 PR。候選版本變更後重新建置預覽、驗證、審查並申請核准。
