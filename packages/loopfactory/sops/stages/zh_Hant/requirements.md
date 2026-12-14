# 確認需求與驗收標準

讀取原始文件 subject 的 `requirement`。確認功能範圍、預期輸入與輸出、限制、風險、驗收案例與驗證指令。保留原始需求，讓後續階段能對照同一份基準。

1. 核對專案中獲准使用的相對路徑 `repositoryPath`、`candidateDirectory`，以及 `repository`、`baseRef`、`baseSha`、`headRef` 和非空的必要 CI 檢查清單 `requiredChecks`。缺少資料時先請求補充，不能猜測目標或跳過 CI。
2. 委派受管的 Coding Runtime 產生下列檔案。確認需求不代表獲准推送、建立 PR、合併、發布或部署。
3. 逐一讀取專案階段目標與本次 Invocation 交付目錄中的檔案，核對內容與不可變 Artifact 後才正式接受原始 summary。兩者分別以專案根目錄與交付根目錄為準，必須實際寫入。

## 必要交付檔案

- `requirements.md` 記錄完整需求、範圍外事項、驗收案例、指令與風險。
- `request.json` 保存原始請求、目標、限制、預期行為與上述欄位，不含憑證。

後續階段的 `requirement` 始終來自原始 subject。平台產生的 `result` 透過 `previous` 傳遞已接受的 Artifact 證據，不可自行編造。
