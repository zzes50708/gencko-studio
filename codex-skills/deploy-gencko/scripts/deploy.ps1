#requires -Version 5.1
[CmdletBinding()]
param(
  [string[]]$Files,
  [string]$Message = 'redeploy',
  [switch]$Publish
)
$ErrorActionPreference = 'Stop'
function Invoke-GenckoGit([string[]]$Arguments) {
  & git --literal-pathspecs -c core.quotePath=false @Arguments
  if ($LASTEXITCODE -ne 0) { throw "Git failed ($LASTEXITCODE): $($Arguments[0])" }
}

if (!$Files -or [string]::IsNullOrWhiteSpace($Message)) { throw 'Specify -Files and a nonempty message.' }
$root = (Resolve-Path -LiteralPath "$PSScriptRoot/../../..").Path
if ((Get-Location).Path -ne $root -or !(Test-Path -LiteralPath '.git') -or $env:GIT_DIR -or $env:GIT_WORK_TREE -or $env:GIT_INDEX_FILE) {
  throw 'Use the project root and default Git environment.'
}
if ((Invoke-GenckoGit @('symbolic-ref','--short','HEAD')) -cne 'main') { throw 'Expected main.' }
$base = Invoke-GenckoGit @('rev-parse','HEAD')
$paths = @()
$untracked = @()
foreach ($file in $Files) {
  if ([string]::IsNullOrWhiteSpace($file)) { throw 'Empty file name.' }
  $path = $file.Replace('\','/')
  if ($path -match '(^|/)(\.{1,2}|\.git|)($|/)|[:*?\x00-\x1f]|[. ](/|$)' -or $paths -contains $path) {
    throw "Expected unique project-relative file: $path"
  }
  if (Test-Path -LiteralPath $path -PathType Container) { throw "Directory refused: $path" }
  $matchesFound = @(Invoke-GenckoGit @('ls-files','--cached','--others','--exclude-standard','--',$path))
  if (!$matchesFound.Count) {
    $matchesFound = @(Invoke-GenckoGit @('ls-tree','-r','--name-only',$base,'--',$path))
  }
  if ($matchesFound.Count -ne 1 -or $matchesFound[0] -cne $path) { throw "Unknown, ignored or ambiguous file: $path" }
  $status = @(Invoke-GenckoGit @('status','--porcelain=v1','--no-renames','--untracked-files=all','--',$path))
  if ($status.Count -ne 1 -or ($status[0][0] -ne ' ' -and $status[0][1] -ne ' ' -and !$status[0].StartsWith('??'))) {
    throw "Expected one changed file without partial staging: $path"
  }
  Write-Host $status[0]
  if ($status[0].StartsWith('??')) { $untracked += $path }
  $paths += $path
}
if (!$Publish) { Write-Host 'Preview only. No commit or push.'; return }
$remote = Invoke-GenckoGit @('ls-remote','--exit-code','origin','refs/heads/main')
if (($remote -split '\s+')[0] -ne $base) { throw 'Local and remote main differ. Review before publishing.' }
# 只讓 Git 辨識新檔。提交檢查失敗時，不把工作區內容留在暫存區。
if ($untracked.Count) { Invoke-GenckoGit (@('add','--intent-to-add','--') + $untracked) }
Invoke-GenckoGit (@('commit','--only','-m',$Message,'--') + $paths)
$sha = Invoke-GenckoGit @('rev-parse','HEAD')
$parents = Invoke-GenckoGit @('show','-s','--format=%P',$sha)
$changed = @(Invoke-GenckoGit @('diff','--no-renames','--name-only',$base,$sha,'--'))
if ($parents -ne $base -or (Compare-Object -CaseSensitive $paths $changed)) {
  throw 'Unexpected commit scope. Local commit retained. Push stopped.'
}
Invoke-GenckoGit @('push','origin',"$($sha):refs/heads/main")
