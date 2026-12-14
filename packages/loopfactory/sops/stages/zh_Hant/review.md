# 獨立審查程式碼

讀取原始 subject 的 `requirement` 和 `previous` 中 verify 的驗證證據。

1. 確認 verification.json 的 status=pass。沿 Artifact 參照讀取完整候選版本、原始需求和驗證結果，核對 SHA-256，不能只看報告。
2. 委派獨立於實作與驗證的 Coding Invocation，審查同一份原始碼的正確性、安全性及迴歸風險，不得修改候選版本。
3. 若有阻斷問題、缺檔或不明結果，留下診斷並停止，不接受原始 summary。修改後須重新封存、驗證與審查。
4. 確認符合條件後才提出核准請求。指定 PR 標題、內容、既有 PR 編號（如有）及允許動作。不得包含合併、發布或部署。

## 必要交付檔案

- `review-report.md` 記錄審查結果、影響、證據與阻斷問題。
- `approval-request.json` 記錄 status=ready/failed/blocked、repository、baseRef、baseSha、headRef、headSha、archiveSha256、非空 requiredChecks、原始需求、候選及驗證 Artifact 參照與摘要。請求範圍僅限推送與建立或更新指定 PR。

分別以專案根目錄與本次 Invocation 交付根目錄為準，將兩個檔案寫入指定位置並核對後，才正式接受原始 summary。請求檔案不代表授權。須由本次執行的專案 owner 或 manager 透過原生 human_gate 正式核准。
