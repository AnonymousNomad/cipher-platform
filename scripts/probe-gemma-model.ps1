# PROBE A GEMMA MODEL ON THIS HOST
#   1. starts the pinned llama-server against a model + projector,
#   2. waits for it to become healthy,
#   3. runs the model decision battery against it,
#   4. stops the server and reports what was measured.
#
# Nothing here is mocked: the model is the real weights, served by the real
# runtime, answering real requests.
#
# Usage:
#   powershell -File scripts/probe-gemma-model.ps1 `
#     -Model <model.gguf> -Mmproj <mmproj.gguf> -Port 8081 -Context 4096 `
#     -Image <screenshot.png> -Out <outJson>

param(
  [Parameter(Mandatory=$true)][string]$Model,
  [string]$Mmproj = '',
  [int]$Port = 8081,
  [int]$Context = 4096,
  [string]$Image = '',
  [string]$Out = 'C:\NomadicLabs\StorageIncidents\model-battery.json',
  [string]$Server = 'E:\covert-engine\build\llama-cpu-server\bin\llama-server.exe'
)

$ErrorActionPreference = 'Stop'
$log = [System.IO.Path]::ChangeExtension($Out, '.server.log')
if (-not (Test-Path -LiteralPath $Model)) { throw "MODEL_NOT_FOUND $Model" }
if (-not (Test-Path -LiteralPath $Server)) { throw "SERVER_NOT_FOUND $Server" }

$args = @(
  '-m', $Model,
  '--host', '127.0.0.1', '--port', "$Port",
  '-c', "$Context", '-ngl', '0', '--no-warmup',
  '--jinja', '-fa', 'on'
)
if ($Mmproj) { $args += @('--mmproj', $Mmproj) }

Write-Host "START $Server $($args -join ' ')"
$proc = Start-Process -FilePath $Server -ArgumentList $args -RedirectStandardOutput $log -RedirectStandardError "$log.err" -PassThru -WindowStyle Hidden

$ready = $false
for ($i = 0; $i -lt 180; $i++) {
  Start-Sleep -Seconds 5
  if ($proc.HasExited) { throw "SERVER_EXITED code=$($proc.ExitCode); see $log.err" }
  try {
    $h = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/health" -UseBasicParsing -TimeoutSec 5
    if ($h.StatusCode -eq 200) { $ready = $true; break }
  } catch { /* not up yet */ }
}
if (-not $ready) { try { $proc.Kill() } catch {}; throw "SERVER_NOT_READY; see $log.err" }
Write-Host "SERVER_READY pid=$($proc.Id) port=$Port"

$imageArg = if ($Image -and (Test-Path -LiteralPath $Image)) { $Image } else { '' }
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'E:\nodejs\node-v26.4.0-win-x64\node.exe' }

try {
  & $node 'E:\pc-manager\scripts\model-decision-battery.mjs' "http://127.0.0.1:$Port" 'local-model' $Out $imageArg
  $batteryExit = $LASTEXITCODE
} finally {
  try { $proc.Kill(); $proc.WaitForExit(10000) } catch { /* already gone */ }
}

Write-Host "--- server timings (tail) ---"
Get-Content -LiteralPath "$log.err" -Tail 12 -ErrorAction SilentlyContinue |
  Where-Object { $_ -match 'load time|eval time|total time|sampling' } |
  ForEach-Object { Write-Host $_ }
exit $batteryExit
