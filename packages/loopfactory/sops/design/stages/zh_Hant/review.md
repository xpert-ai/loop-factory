# 獨立評審可行性與風險

由獨立於設計者的評審助理委派單獨的 Coding Invocation。讀取 `requirement` 與 `previous` 中已接受的證據，依 revision.json 的引用找到兩份需求檔案。核對 revisionId 及包含清單在內的四份方案檔案與已接受的 Artifact 版本。依原件重算 sha256 與位元組數 size。禁止改寫方案。

- `review.md` 逐項記錄發現、證據、影響與處理建議。檢查可行性、相依項目、安全性、相容性、復原方式與備選方案，核實各項需求對應的介面行為與驗收檢查。
- 僅在所有阻礙排除後產生 `approval-request.json`，寫明 status=ready、scope=design_freeze、runId、roundId、generation、revisionId 與六份輸入檔案的確切引用。每份記錄 fileName、artifactId、versionId、sha256 與 size。只請求專案擁有者或管理員凍結此版本。

缺少證據、版本變動或仍有阻礙時保留診斷，不接受原 summary。修訂後重新評審。通過後將兩份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。凍結須經平台人工關卡核准。禁止實作方案。
