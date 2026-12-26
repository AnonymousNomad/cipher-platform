param([int]$GapMs=4000)
$ErrorActionPreference='Stop'
$t=(Get-Content 'E:/CipherHome/state/http-auth/operator.token' -Raw).Trim()
$h=@{Authorization=('Bearer '+$t)}
$sess='E:\CipherHome\state\computer-use-session.json'
$out='E:\cipher-platform\evidence\cu-session-proof-20261219.json'
$steps=@()

# 1. START THE SEQUENCE (this is what the capability layer does on the first action)
$body=@{ capability='computer_click'; args=@{x=1450;y=520} } | ConvertTo-Json -Depth 5
try {
  $inv=Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/pending/execute -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 30
  $steps += @{ step='invoke_click'; ok=$true; at=(Get-Date).ToString('HH:mm:ss') }
} catch { $steps += @{ step='invoke_click'; ok=$false; error=$_.Exception.Message } }
Start-Sleep -Milliseconds $GapMs
$st1 = if(Test-Path $sess){ (Get-Content $sess -Raw | ConvertFrom-Json) } else { $null }
$steps += @{ step='after_gap_1'; session_active=if($st1){$st1.active}else{$false}; capability=if($st1){$st1.capability}else{$null} }

# 2. A SECOND ACTION, WELL AFTER THE FIRST
Start-Sleep -Milliseconds $GapMs
$body2=@{ capability='computer_type'; args=@{text='cipher'} } | ConvertTo-Json -Depth 5
try {
  $inv2=Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/pending/execute -Headers $h -ContentType 'application/json' -Body $body2 -TimeoutSec 30
  $steps += @{ step='invoke_type'; ok=$true; at=(Get-Date).ToString('HH:mm:ss') }
} catch { $steps += @{ step='invoke_type'; ok=$false; error=$_.Exception.Message } }
Start-Sleep -Milliseconds $GapMs
$st2 = if(Test-Path $sess){ (Get-Content $sess -Raw | ConvertFrom-Json) } else { $null }
$steps += @{ step='after_gap_2'; session_active=if($st2){$st2.active}else{$false}; capability=if($st2){$st2.capability}else{$null} }

# 3. END THE SEQUENCE (what the resident does at the end of a turn)
$env:CIPHER_HOME='E:\CipherHome'
Push-Location 'E:\pc-manager'
$endOut = & 'E:\nodejs\node-v26.4.0-win-x64\node.exe' -e "import('./src/capabilities/computer.mjs').then(m=>{m.endComputerUse();console.log('ENDED')})" 2>&1
Pop-Location
$st3 = if(Test-Path $sess){ (Get-Content $sess -Raw | ConvertFrom-Json) } else { $null }
$steps += @{ step='after_end'; session_active=if($st3){$st3.active}else{$false}; end_out=($endOut -join ' ') }

[ordered]@{ at=(Get-Date).ToString('o'); steps=$steps } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $out -Encoding utf8
'DONE'