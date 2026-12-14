# 簽發發布回條

1. 讀取 `requirement` 和 `previous` 中已接受的 verification.json、verification.log。依參照核對原始候選套件、上游驗收、approval-request.json、human_approval 正式決定和 operation.json。檢查 Artifact 版本、摘要和位元組數。逐項核對 runId、roundId、packageName、packageVersion、artifactId、versionId、sha256、size、targetId 和 operationId。
2. 要求操作在核准範圍內成功，獨立驗收涵蓋所有 requiredChecks 且 status=pass。證據缺漏、失敗、結果不明、回合遭取代或已復原時停止，保留診斷，暫不接受原 summary，禁止簽發成功回條。
3. 在 `release-receipt.json` 記錄核對後的識別資訊、實際部署回條、核准參照、證據連結與時間。僅在適用時附上實際 Git 提交或 PR 編號與連結。禁止虛構回條或寫入遠端。在 `release-report.md` 說明影響、驗收結果、偏差與剩餘限制。

將移除敏感資訊的兩份檔案分別寫入指定的專案目標和本次 Invocation 交付目錄。核對兩處檔案和匯出的 Artifact 後才接受原 summary。
