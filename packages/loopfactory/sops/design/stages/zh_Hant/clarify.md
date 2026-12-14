# 釐清方案需求

閱讀原始 `requirement` 與獲准查閱的背景資料。僅就影響範圍、可行性或驗收的待決問題向需求方求證。釐清需求不代表取得實作授權。

- `requirements.md` 記錄來源版本、目標、限制、排除項目與假設，為每項需求指派固定編號並寫明可衡量的驗收標準。
- `open-questions.json` 記錄問題、影響與已取得答覆的來源。仍有阻礙時標記 status=needs_information。驗收標準可檢驗且問題已解決後才能標記 status=ready。

委派一次只撰寫文件的 Coding Invocation。將兩份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact。受阻時保留紀錄並請求補充，不接受原 summary。就緒後才能正式接受該 summary。禁止修改程式碼或啟動開發。
