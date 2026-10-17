$projectPath = Split-Path -Parent $PSScriptRoot
$recordsPath = Join-Path $projectPath 'work\run\processes.json'
if (-not (Test-Path -LiteralPath $recordsPath)) {
  Write-Output 'No background Field Club processes are recorded.'
  exit 0
}
$records = Get-Content -Raw -LiteralPath $recordsPath | ConvertFrom-Json
foreach ($record in $records) {
  $ownedProcess = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
  if ($ownedProcess -and $ownedProcess.StartTime.ToUniversalTime().Ticks.ToString() -eq $record.startedUtcTicks -and $ownedProcess.Path -eq $record.executable) {
    Stop-Process -Id $ownedProcess.Id
    Write-Output "Stopped $($record.label)."
  }
}
