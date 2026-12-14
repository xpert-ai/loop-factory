# 建立或更新 PR 並檢查 CI

讀取原始 subject 的 `requirement`，以及 `previous` 中 review_code 的審查報告和 approval-request.json。

1. 讀取已接受且 status=ready 的請求，核對需求、候選和驗證證據。階段助理須透過本次 Project Task 或 Pipeline 取得 human_approval 的正式 approved 回條，傳遞對應證據與精確授權範圍。缺少查詢能力、回條不可讀、失效或只有請求檔案時停止。
2. 確認授權對應同一次執行、需求與候選版本。儲存庫、base、head 或候選版本有變動時，重新驗證、審查並請求核准。
3. 只委派具備已授權儲存庫憑證與 GitHub/CI 能力的 Runtime。憑證僅來自授權設定，不得寫入檔案、向使用者索取權杖或借用其他專案的權限。
4. 核對本機候選 headSha、摘要、遠端 baseSha 和原 head。僅在授權範圍內以非強制方式推送，隨後重新查詢遠端 head，必須等於已核准的 headSha。
5. 依確切儲存庫、base 和 head 查詢既有 PR，確認相符後沿用，沒有才建立。寫入結果不明時先查詢原操作，不重複推送、建立 PR 或重新編碼。
6. 逐項核對該 headSha 的非空 requiredChecks，只有全部 completed/success 才通過。等待、失敗、遺漏、未知、取消、略過、同名歧義或其他提交的結果均不算成功。等待時持續觀察原任務。
7. 正式接受原始 summary 前再次查詢 PR 的 base、head 與 CI，記錄觀察時間。禁止合併、發布或部署。

## 必要交付檔案

- `pr-receipt.json` 記錄儲存庫、PR 編號與網址、base/head 參照與 SHA、候選摘要、核准回條、原始證據鏈及遠端操作結果。
- `ci-report.json` 記錄同一 headSha 的 requiredChecks、各項名稱、狀態、結論、實際執行 ID、網址與查詢時間。
- `pr-report.md` 說明實際操作、檢查結果和未完成事項。

以專案根目錄及本次 Invocation 交付根目錄為準，分別寫入三份檔案。不得接受失敗或占位回條。平台收集檔案與正式接受紀錄，並未自動認證 PR 或 CI。
