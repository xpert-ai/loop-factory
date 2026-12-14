# 獨立確認同一測試由失敗轉為通過

從 `previous` 讀取 implement_fix 的四份 Artifact。沿 candidate.json 追溯原始缺陷、diagnosis.json 與 failure-evidence.json。核對 repository、baseSha、headSha、archiveSha256、caseId、testSha256、各參照及位元組數。候選目錄、階段副本或封存檔不一致時停止。

1. 由獨立於實作者的助理委派新的 Coding Invocation，分別在兩個乾淨的隔離目錄使用原始基準版本與已封存的候選版本。維持相同的環境、指令、測試內容、輸入與斷言。
2. 重跑同一案例。基準版本必須因原始缺陷失敗，候選版本必須實際通過。基準版本通過、失敗原因不符、環境故障、替換或略過測試、結果不穩定均不能通過。
3. 複核測試前後的候選摘要。不得修補候選版本。只有證據完整、before=fail、after=pass 且候選版本未變時才能記錄 status=pass 並接受原始 summary。其餘情況保留 failed 或 blocked 證據並停止。

## 交付

- `verification-report.md` 列出修復前後對照、差異與結論。
- `verification.json` 記錄上述識別資料、兩次結果、狀態、原始失敗與候選 Artifact 參照、SHA-256 及位元組數。
- `verification-output.log` 分別記錄兩次執行的實際指令、環境、輸出與結束狀態。

在專案階段目標與本次 Invocation 交付目錄分別寫入並讀取三個檔案。實作者的自我測試不能取代獨立執行。
