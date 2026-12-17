---
name: deploy-gencko
description: 在 gencko-vercel 專案預覽指定檔案，僅於使用者明確要求部署時提交並推送至 main。
---

# 發布 GENCKO

在專案根目錄用 PowerShell 執行。先檢查差異，逐一列出屬於本次工作的檔案。不要加入其他視窗的變動，同一檔案有混合修改時先拆分。以下以兩份文件為例。

```powershell
$selection = @('docs/README.md', 'docs/architecture/routes.md')
& .\codex-skills\deploy-gencko\scripts\deploy.ps1 -Files $selection
```

預設只顯示狀態，不提交、不推送、不連線。只接受相對檔名，支援方括號與刪除。搬移時列出新舊兩個路徑。未變更、部分暫存、目錄或忽略的未追蹤檔案會停止執行。

確認使用者已授權部署且檔案內容仍符合本次範圍後，才執行以下命令。

```powershell
& .\codex-skills\deploy-gencko\scripts\deploy.ps1 -Files $selection -Message '更新文件索引與路由' -Publish
```

本機 main 必須與 origin/main 同步。只提交指定檔案的完整工作區內容，核對父提交和檔名後推送該提交。失敗時檢查暫存區、本機提交與遠端差異，保留現場，不強制推送。推送成功後另查部署結果。

新檔只先登記追蹤意圖。若提交檢查未通過，可能留下新檔的追蹤標記。先核對工作區及暫存差異，再針對原清單重試。若已建立提交但推送失敗，先比對本機與遠端提交，不要重複建立提交。
