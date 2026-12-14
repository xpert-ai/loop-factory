# 撰寫可供評審的方案

讀取 `requirement` 與 `previous` 中已接受的證據。找到 requirements.md 和 open-questions.json，逐一核對 Artifact 版本、sha256 與位元組數 size。要求 status=ready 且沒有尚未排除的阻礙。

- `proposal.md` 說明技術方案、元件、資料流、備選方案與取捨、相依項目、移轉風險與復原方式。
- `interfaces.md` 定義輸入、輸出、錯誤、存取規則與相容性。介面不變時說明依據與現有邊界。
- `acceptance-plan.md` 依需求編號列出前提、步驟、可觀察的結果與失敗情境。只擬定計畫，不宣稱已執行。
- `revision.json` 指派唯一的 revisionId，引用兩份輸入的 Artifact 版本，並記錄上述三份文件最終內容對應的 fileName、sha256 與 size。清單不含自身摘要。評審時再從正式接受的證據取得四份檔案的實際版本。

委派一次只撰寫文件的 Coding Invocation。將四份檔案分別寫入指定的專案目標與本次 Invocation 交付目錄。核對兩處的檔案與匯出的 Artifact，確認無誤後才接受原 summary。涵蓋不全、限制衝突或摘要不符時停止。禁止修改程式碼、部署或自行核准方案。
