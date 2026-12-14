# 明訂本次申請核准的範圍

1. 讀取 `requirement` 和 `previous` 中已接受的 candidate.json、acceptance.md。核對 Artifact 版本、sha256 和 size，對照原始套件複查上游驗收決定。以唯讀方式檢查唯一外部目標 targetId。遇到 current-instance 時停止，改用平台既有的安裝流程。禁止透過本階段安裝到主機。
2. 在 `impact.md` 記錄基準版本與摘要、相依項目、受影響使用者、停機時間、所需權限及風險。確認交付工具能限制範圍、防止重複操作並查詢原始請求。要求獨立驗收助理可存取實際目標，列出非空的 requiredChecks 和預期結果。
3. 在 `approval-request.json` 固定 runId、roundId、packageName、packageVersion、artifactId、versionId、sha256、size、證據參照、targetId、baseline、工具、allowedActions、expiresAt 和 requiredChecks。未明確要求時 allowReplace、allowRestart 均為 false。列出目標已設定的 recoveryPlan，寫明觸發條件、範圍與原版本，無方案則填 null。涉及 Git 或 PR 時逐項列明操作、儲存庫及修訂版本。未列出的操作一律禁止。
4. 僅完整且可查證的申請可標記 status=ready。缺少證據、範圍不清或無法執行檢查時請求釐清，停止並暫不接受原 summary。專案擁有者或管理員須核准本次申請，規劃本身不授予寫入權限。

將移除敏感資訊的兩份檔案分別寫入指定的專案目標和本次 Invocation 交付目錄。核對兩處檔案和匯出的 Artifact 後才接受原 summary。
