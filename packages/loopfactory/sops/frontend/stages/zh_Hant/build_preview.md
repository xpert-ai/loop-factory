# 建置可核實的臨時預覽

讀取 `requirement` 與 `previous` 中已接受的證據，核對 candidate.json、candidate.tar.gz 和 test-output.log 的 Artifact 版本、SHA-256 與位元組數。確認 headSha 和 archiveSha256 後，委派獲准的 Coding Invocation 從該封存檔隔離建置。禁止修改候選版本或部署至正式環境。

- `preview.json` 記錄唯一的 previewId、headSha、archiveSha256、實際提供服務的建置摘要 buildSha256、候選 Artifact 引用、不含憑證的預覽網址、獲准存取的對象、到期時間 expiresAt、清理負責人與線上版本核對方式。
- `build.log` 記錄工具鏈、命令、結束碼、入口頁面與資源的實際檢查結果及觀察時間。移除密鑰、簽署連結與隱私資料。

依約定的存取原則核實瀏覽器驗證人員與人工核准人都能存取。只有本機程序執行中或 HTTP 200 不足以通過。存取權、建置版本、有效期限或清理安排不明時記錄 status=blocked，暫停驗收。將兩份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact 後才接受原 summary。重新建置後原檢查與核准失效。
