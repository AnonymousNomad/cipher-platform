# Launch Cipher: start the local server, then open his world in an app window.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$port = if ($env:CIPHER_PORT) { $env:CIPHER_PORT } else { 8741 }

Start-Process -FilePath 'node' -ArgumentList 'src/main.mjs' -WorkingDirectory $root -WindowStyle Hidden
Start-Sleep -Seconds 2

$url = "http://127.0.0.1:$port/"
foreach ($exe in @(
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
)) {
  if (Test-Path -LiteralPath $exe) {
    Start-Process -FilePath $exe -ArgumentList "--app=$url", '--window-size=900,1000'
    exit 0
  }
}
Start-Process $url
