# 獨立審查修復

讀取原始 `requirement` 及 `previous` 中 regression_check 的報告。只有 regression.json 與 verification.json 均為 status=pass 才能繼續。

1. 沿 Artifact 參照讀取原始失敗、診斷、實作、獨立比對及迴歸日誌，核對 caseId、testSha256、baseSha、headSha、archiveSha256。確認原始案例前後未變，基準版本因目標缺陷失敗，候選版本通過且迴歸測試無遺漏。
2. 委派獨立於實作和驗證的 Coding Invocation 審查同一候選版本的原始碼差異。檢查根因、最小範圍、正確性、安全性與迴歸風險，不修改候選版本。
3. 發現阻斷問題、缺少檔案或結果不明時保留診斷，不接受原始 summary。變更候選版本後須重新封存、驗證、執行迴歸測試與審查。通過後才提出核准請求。

## 交付

- `review-report.md` 記錄影響、證據、發現與阻斷問題。
- `approval-request.json` 記錄 status=ready/failed/blocked、repository、baseRef、baseSha、headRef、headSha、archiveSha256、非空 requiredChecks、原始缺陷和各階段 Artifact 參照、SHA-256、位元組數、PR 標題、內容及既有編號。僅請求非強制推送與建立或更新指定 PR。

分別寫入專案階段目標與本次 Invocation 交付目錄，核對後才正式接受原始 summary。請求不代表授權。只有本次執行的原生 human_gate 正式核准才允許後續 PR 操作，禁止合併、發布或部署。
