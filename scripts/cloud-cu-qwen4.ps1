param([string]$Provider='nvidia', [string]$Model='qwen/qwen4-35b-a3b', [int]$TimeoutSec=900)
$ErrorActionPreference='Stop'
$t=(Get-Content 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$h=@{Authorization=('Bearer '+$t)}
$obj='Open Microsoft Edge, then type google into the address bar, then open the Google homepage.'
$body=@{ provider=$Provider; model=$Model; objective=$obj; acceptance_criteria=@('Microsoft Edge is open','the address bar contains google','the Google page is loaded') } | ConvertTo-Json -Depth 5
$out='E:\cipher-platform\evidence\cloud-cu-qwen4-20261219.json'
$sw=[Diagnostics.Stopwatch]::StartNew()
try {
  $r=Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/cloud/mission -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec $TimeoutSec
  $sw.Stop()
  $r | ConvertTo-Json -Depth 14 | Set-Content -LiteralPath $out -Encoding utf8
  'OK ms=' + $sw.ElapsedMilliseconds
} catch {
  $sw.Stop()
  [ordered]@{ error=$_.Exception.Message; ms=$sw.ElapsedMilliseconds } | ConvertTo-Json | Set-Content -LiteralPath $out -Encoding utf8
  'ERR ' + $_.Exception.Message
}