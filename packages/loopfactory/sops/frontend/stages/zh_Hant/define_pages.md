# 確認頁面與互動需求

閱讀原始 `requirement`、設計依據與獲准的儲存庫範圍。實作前確認有獲准的臨時預覽環境，評審人員能存取，實際瀏覽器能觀察請求。缺少能力或範圍不明時記錄 status=blocked，解決前不接受原 summary。

- `pages.md` 記錄路由、角色、測試資料、導覽、響應式版面，以及載入、空白、失敗與成功狀態。標明視覺參照與允許的偏差。
- `acceptance.json` 固定 repository、baseRef、baseSha、headRef、非空的 requiredChecks、目標瀏覽器、檢視區與迴歸測試案例。各情境指派 caseId，列出前提、步驟、預期畫面、請求方法、路徑、回應與副作用，或明確註明不應發出請求。涵蓋鍵盤、焦點、無障礙名稱、對比度與重排標準。

委派一次 Coding Invocation，將兩份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。使用模擬測試資料，證據中禁止包含憑證或簽署連結。
