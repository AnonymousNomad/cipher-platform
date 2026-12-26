$ErrorActionPreference='Stop'
$t='6b5b77746b62758e3347eb8bb72f2de7ca5c06470672e53f4fa53ab679566938'
$h=@{Authorization=('Bearer '+$t)}
$body=@{ message='Open Microsoft Edge and search the web for google, then open the Google homepage.' } | ConvertTo-Json
$r=Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8741/api/chat -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 900
$r | ConvertTo-Json -Depth 8 -Compress | Set-Content -LiteralPath 'E:\cipher-platform\evidence\cu-model-task3-result.json' -Encoding utf8
'DONE'