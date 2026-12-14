# 對固定候選版本執行迴歸測試

讀取 verify_fix 的 `previous` 證據。確認 verification.json 為 status=pass、before=fail、after=pass，沿參照核對 caseId、testSha256、baseSha、headSha、archiveSha256 與 diagnosis.json 的迴歸範圍。

1. 獨立驗證助理在隔離目錄針對同一固定候選版本執行受影響模組、邊界條件及相鄰功能的測試。涵蓋診斷列出的每個案例並檢查預期結果。不能只重跑原始缺陷案例。
2. 核對執行前後的候選摘要，不修改候選版本。測試集為空、有失敗、遺漏、略過或不明結果時保留診斷並停止，不接受 summary。所有相關測試實際通過才記錄 status=pass。
3. 將三個檔案寫入專案階段目標及本次 Invocation 交付目錄，讀取並核對後才正式接受原始 summary。

## 交付

- `regression-report.md` 列出影響範圍、涵蓋情況、風險與結論。
- `regression.json` 記錄候選識別資料、案例結果、狀態、驗證及前序 Artifact 參照、SHA-256 與位元組數。
- `regression-output.log` 保留實際指令、輸出與結束狀態。
