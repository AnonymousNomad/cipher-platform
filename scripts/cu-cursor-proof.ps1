param([int]$TimeoutSec=300)
$ErrorActionPreference='Stop'
$t=(Get-Content 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$h=@{Authorization=('Bearer '+$t)}
$out='E:\cipher-platform\evidence\cu-cursor-proof-20261219.json'
$sess='E:\CipherHome\state\computer-use-session.json'
$steps=@()
$msg='Click with the mouse at 1450, 520 on the desktop. That spot is empty dark space and harmless.'
$body=@{ message=$msg } | ConvertTo-Json
$chat = Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/chat -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec $TimeoutSec
$steps += @{ step='chat'; tool_calls=@($chat.data.tool_calls | ForEach-Object { $_.tool + ' ' + $_.error }); reply=([string]$chat.reply).Substring(0,[Math]::Min(300,([string]$chat.reply).Length)) }
$p = Invoke-RestMethod -Uri http://127.0.0.1:8741/api/pending -Headers $h -TimeoutSec 10
$rec = @($p.pending | Where-Object { $_.capability -eq 'computer_click' })[0]
if(-not $rec){ $steps += @{ step='approval'; found=$false } } else {
  $steps += @{ step='approval'; found=$true; id=$rec.id; args_summary=$rec.args_summary }
  $d=Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/pending/decide -Headers $h -ContentType 'application/json' -Body (@{id=$rec.id;decision='approved';by='operator';note='proof'}|ConvertTo-Json) -TimeoutSec 15
  $x=Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/pending/execute -Headers $h -ContentType 'application/json' -Body (@{id=$rec.id}|ConvertTo-Json) -TimeoutSec 60
  $steps += @{ step='executed'; ok=$x.pending.result.ok; error=$x.pending.result.error }
}
$st = if(Test-Path $sess){ (Get-Content $sess -Raw | ConvertFrom-Json) } else { $null }
$steps += @{ step='session'; active=if($st){$st.active}else{$false}; capability=if($st){$st.capability}else{$null} }
$cur='E:\CipherHome\state\computer-use-cursor.state'
$steps += @{ step='cursor'; state=if(Test-Path $cur){(Get-Content $cur -Raw).Trim()}else{'ABSENT'}; mtime=if(Test-Path $cur){(Get-Item $cur).LastWriteTimeUtc.ToString('HH:mm:ss')}else{$null} }
[ordered]@{ at=(Get-Date).ToString('o'); steps=$steps } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $out -Encoding utf8
'DONE'