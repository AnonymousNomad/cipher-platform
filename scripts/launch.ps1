# Open Cipher's face in its own app window, using the repo launcher.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$port = if ($env:CIPHER_PORT) { $env:CIPHER_PORT } else { 8741 }
# The launcher probes the same port: pass the resolved port through explicitly
# so a CIPHER_PORT override reaches cipher-service.cmd. CIPHER_HOME (if set)
# is inherited the same way.
$env:CIPHER_PORT = "$port"
$url = "http://127.0.0.1:$port/desktop/index.html"

# The launcher (scripts/cipher-service.cmd) is idempotent: a healthy daemon is
# left alone, a missing one is started detached. Never spawn a second node.
& (Join-Path $root 'scripts' 'cipher-service.cmd')

$healthy = $false
for ($i = 0; $i -lt 30; $i++) {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri "http://127.0.0.1:$port/health"
    if ($r.StatusCode -eq 200) { $healthy = $true; break }
  } catch { Start-Sleep -Seconds 1 }
}

foreach ($exe in @(
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
)) {
  if (Test-Path -LiteralPath $exe) {
    Start-Process -FilePath $exe -ArgumentList "--app=$url", '--window-size=1920,1080'
    exit 0
  }
}
Start-Process $url
