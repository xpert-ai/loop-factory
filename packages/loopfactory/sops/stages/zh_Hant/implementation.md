# 實作並封存候選版本

依原始 subject 的 `requirement` 和 `previous` 中來自 define_requirements 的 requirements.md、request.json 實作。讀取原檔並核對已接受的雜湊值。

1. 核對本機基準與 baseSha。委派受管的 Coding Runtime，只在獲准的儲存庫與隔離目錄內工作，保留他人尚未提交的變更。
2. 依驗收條件執行測試，建立本機候選提交並記錄 headSha。本階段不得推送或操作 PR。
3. 封存原始碼、測試與重現步驟。確認候選目錄、專案階段副本和本次 Invocation 交付副本都存在，逐一比對實際位元組數與 SHA-256。

## 必要交付檔案

- `candidate.tar.gz` 包含可重新驗證的原始碼與測試，排除憑證、快取、node_modules 與 .git。
- `candidate.json` 包含 repository、baseRef、baseSha、headRef、headSha、archiveSha256、各檔案的相對路徑、雜湊值與位元組數，並保留需求和請求的 Artifact 參照與摘要。
- `implementation-report.md` 記錄變更、測試指令、結果與未完成事項。
- `test-output.log` 保存實際輸出與結束狀態。

依平台指定的專案根目錄與交付根目錄分別寫入四份檔案。階段助理須讀取檔案、日誌與不可變 Artifact 後才正式接受原始 summary。測試失敗、缺檔、執行結果不明或偏離需求時停止，不以重跑實作找回遺失的交付。候選版本或目標變更後，必須重新驗證、審查與核准。
