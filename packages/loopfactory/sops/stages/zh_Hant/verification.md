# 獨立驗證候選版本

讀取原始 subject 的 `requirement`，沿 `previous` 取得 implement 的候選證據及原始 requirements.md、request.json。

1. 逐一核對候選封存檔、candidate.json、專案候選目錄和實作階段副本的 SHA-256 與位元組數。任一必要位置缺檔或不一致都須停止。
2. 委派與實作不同的 Coding Invocation，在隔離目錄內重驗固定候選版本。依原始驗收標準設計邊界和迴歸案例，不能從實作方測試反推預期結果。
3. 測試前後核對候選版本不變。不可直接修補候選版本。僅在全數通過、日誌真實且 status=pass 時正式接受原始 summary。

## 必要交付檔案

- `verification-report.md` 說明方法、結果、缺口與結論。
- `verification.json` 記錄 status=pass/failed/blocked、同一候選版本的識別資料、四份實作 Artifact 的參照、SHA-256、位元組數與原始需求參照。
- `verification-output.log` 保存實際指令、輸出與結束狀態。

以專案根目錄和本次 Invocation 交付根目錄為準，在兩個指定位置寫入上述檔案並核對。匯出不會自動建立副本。獨立驗證不等同 execution-review 認證。failed 或 blocked 時保留證據並停止推進。
