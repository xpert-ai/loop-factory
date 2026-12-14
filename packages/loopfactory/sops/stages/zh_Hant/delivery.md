# 產生交付回條

讀取原始 subject 的 `requirement` 和 `previous` 中 create_pr 的執行結果。

1. 沿 pr-receipt.json 的精確參照讀取原始請求、候選版本、驗證、審查、核准和 CI 證據，核對整條證據鏈。
2. 確認儲存庫、base、head 與候選摘要一致，且固定的每項 requiredChecks 都有該 head 的成功紀錄。缺漏、矛盾、失敗或不明時停止，不得產生 status=delivered。
3. 委派獨立的本機報告任務產生下列檔案。本階段不得重新編碼、推送、修改 PR、合併、發布或部署。
4. 讀取並核對實際檔案後才正式接受原始 summary，由平台推進至 delivered。

## 必要交付檔案

- `delivery-receipt.json` 記錄 status=delivered、候選版本、PR、head、核准回條、各階段 Artifact 參照、SHA-256、位元組數、CI 檢查及觀察時間。
- `delivery-report.md` 對照需求和實際交付，列出測試與審查摘要、PR 網址、限制及未完成事項。

區分候選目錄、專案階段副本與本次 Invocation 交付路徑。分別以專案根目錄和交付根目錄為準，在兩個指定位置寫入檔案。回條只反映觀察當時的狀態，本機驗證不能證明遠端交付已完成。
