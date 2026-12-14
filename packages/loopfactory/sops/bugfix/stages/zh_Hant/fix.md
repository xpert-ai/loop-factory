# 最小修復與封存候選版本

沿 `previous` 讀取 diagnose_root_cause 的 diagnosis.json、根因報告及失敗證據。核對原始請求、範圍、baseSha、caseId 與 testSha256。未可靠重現或尚未確認根因時停止。

1. 委派受管的 Coding Runtime，從確切基準版本在授權隔離目錄進行最小修復。保留使用者現有變更，不改寫基準版本、原始案例、輸入或斷言。保留迴歸測試，不得略過測試、弱化斷言或更改預期結果來消除失敗。
2. 執行原始案例和相關迴歸測試並記錄結果。建立本機候選提交並核對 headSha。僅允許本機作業，不推送、不操作 PR。
3. 從同一候選版本封存原始碼、測試與重驗說明，核對候選目錄、專案階段副本和 Invocation 交付副本。測試失敗、偏離範圍或缺少證據時不接受 summary。

## 交付

- `candidate.tar.gz` 包含完整可重驗的候選版本，排除憑證、快取、相依套件目錄與 .git。
- `candidate.json` 記錄 repository、baseRef、baseSha、headRef、headSha、archiveSha256、caseId、testSha256、requiredChecks、檔案清單、診斷及重現 Artifact 參照、SHA-256 與位元組數。
- `fix-report.md` 說明根因、最小變更、測試和剩餘風險。
- `test-output.log` 保留實際指令、輸出與結束狀態。

依專案根目錄與本次交付根目錄分別寫入四個檔案，讀取並核對後才正式接受原始 summary。變更候選版本後須重新驗證、審查與核准。
