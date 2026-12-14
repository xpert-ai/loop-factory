# 在原始基準版本重現失敗

從原始 `requirement` 讀取缺陷描述、實際與預期行為、重現步驟和環境。確認授權專案內的 repositoryPath、candidateDirectory、repository、baseRef、baseSha、headRef、非空 requiredChecks 和允許範圍。缺少資訊時先請使用者補充。

1. 在隔離環境核對未修改的 baseSha。固定案例編號 caseId、測試內容、輸入、斷言、指令、相依版本與設定。封存可重現的案例、資料和環境說明或記錄不可變參照，計算 testSha256。不要保存憑證。
2. 在原始基準版本重複執行，記錄實際輸出、結束狀態和時間，確認失敗穩定且與報告一致。缺少相依套件、逾時或無關錯誤均不能證明該缺陷。
3. 無法穩定重現時記錄 `needs_information`、嘗試過程與缺少的資訊，停止並請求補充，不接受 summary、不進入修復。此標記是報告結論，不會改變平台狀態。只有重現目標失敗才能標記 `reproduced`。

## 交付

- `reproduction-report.md` 記錄環境、步驟、預期、實際結果與重現結論。
- `failure-evidence.json` 記錄目標、範圍、baseSha、caseId、testSha256、案例參照、指令、失敗特徵與狀態。
- `reproduction-output.log` 保留已遮蔽敏感資訊的原始輸出與結束狀態。

委派受管的 Coding Runtime，在專案階段目標與本次 Invocation 交付目錄分別寫入檔案，路徑以各自根目錄為準。讀取並核對兩份副本後才正式接受原始 summary。禁止推送、操作 PR 或發布。
