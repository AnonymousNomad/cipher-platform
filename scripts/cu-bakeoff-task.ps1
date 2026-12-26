param([string]$Model = '', [string]$Tag = 'default', [int]$TimeoutSec = 600)
$ErrorActionPreference='Stop'
$t=(Get-Content 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$h=@{Authorization=('Bearer '+$t)}
$msg='Open Microsoft Edge and search the web for google, then open the Google homepage.'
$body=@{ message=$msg } | ConvertTo-Json
$out='E:\cipher-platform\evidence\cu-bakeoff-' + $Tag + '.json'
$sw=[Diagnostics.Stopwatch]::StartNew()
try {
  $r=Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/chat -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec $TimeoutSec
  $sw.Stop()
  $rec=[ordered]@{ tag=$Tag; model=$Model; asked=$msg; ms=$sw.ElapsedMilliseconds; reply=[string]$r.reply; state=$r.state; failure=if($r.failure){$r.failure.kind}else{$null}; tool_calls=if($r.data){$r.data.tool_calls}else{$null}; trace_tools=if($r.execution_trace){ @($r.execution_trace.events | Where-Object { $_.kind -like 'tool.*' } | ForEach-Object { [ordered]@{ kind=$_.kind; tool=$_.data.tool; ok=$_.data.ok; error=$_.data.error } }) }else{$null}; mark=$r.mark }
  $rec | ConvertTo-Json -Depth 9 | Set-Content -LiteralPath $out -Encoding utf8
  'OK ' + $out
} catch {
  $sw.Stop()
  [ordered]@{ tag=$Tag; model=$Model; ms=$sw.ElapsedMilliseconds; error=$_.Exception.Message } | ConvertTo-Json | Set-Content -LiteralPath $out -Encoding utf8
  'ERR ' + $_.Exception.Message
}