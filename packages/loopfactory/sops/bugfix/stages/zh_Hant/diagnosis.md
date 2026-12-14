# 找出根因與影響範圍

讀取原始缺陷描述及 `previous` 中 reproduce_failure 的報告、failure-evidence.json 和日誌。核對同一 baseSha、caseId、testSha256 與實際失敗特徵。僅接受狀態為 `reproduced` 的證據。

1. 在固定基準版本追蹤失敗的程式碼路徑。利用最小實驗、日誌與原始碼驗證假設，排除環境差異和無關錯誤，不修改基準版本。
2. 確認根因、最小修復範圍、受影響的呼叫端和相關迴歸案例。證據不足時保留診斷並停止。新增需求另行確認，不擴大本次範圍。

## 交付

- `root-cause-analysis.md` 記錄可查核的現象、程式碼位置、證據、結論與影響範圍。
- `diagnosis.json` 記錄 baseSha、caseId、testSha256、根因、允許範圍、非空的迴歸案例與預期結果，並保留重現階段各 Artifact 參照、SHA-256 與位元組數。

將兩份檔案寫入專案階段目標及本次 Invocation 交付目錄，核對內容後才接受原始 summary。禁止寫入遠端。
