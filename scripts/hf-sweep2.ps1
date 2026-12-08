$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$H = @{ 'User-Agent' = 'cipher-platform-research/1.0' }
$all = New-Object System.Collections.ArrayList

function Add-Page($url, $source) {
  try { $r = Invoke-RestMethod -Uri $url -Headers $H -TimeoutSec 150 }
  catch { Write-Output ('FETCH_FAIL[' + $source + '] ' + $_.Exception.Message); return }
  if (-not $r) { Write-Output ('EMPTY[' + $source + ']'); return }
  foreach ($m in $r) {
    if (-not $m.id) { continue }
    if ($m.id -match 'qwen') { continue }
    $lic = 'none'
    if ($m.tags) { $t = @($m.tags | Where-Object { $_ -like 'license:*' }); if ($t.Count -gt 0) { $lic = ($t -join ',') } }
    $files = @()
    if ($m.siblings) { $files = @($m.siblings | ForEach-Object { $_.rfilename }) }
    $quants = @($files | Where-Object { $_ -match '\.gguf$' } | ForEach-Object { if ($_ -match '([IQ]\d[_A-Za-z0-9]*|F16|BF16)') { $matches[1] } } | Sort-Object -Unique)
    $date = '?'
    if ($m.createdAt) { try { $date = ([datetime]$m.createdAt).ToString('yyyy-MM-dd') } catch { $date = '?' } }
    $hint = ''
    if ($m.id -match '(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)B') { $hint = $matches[0] }
    elseif ($m.id -match '(\d+(?:\.\d+)?)B') { $hint = $matches[0] }
    [void]$all.Add([pscustomobject]@{ id=$m.id; date=$date; dl=$m.downloads; likes=$m.likes; lic=$lic; hint=$hint; quants=($quants -join '|'); nfiles=$files.Count; source=$source })
  }
}

Add-Page 'https://huggingface.co/api/models?filter=gguf&sort=createdAt&direction=-1&limit=200&full=true' 'newest'
Add-Page 'https://huggingface.co/api/models?filter=gguf&sort=likes&direction=-1&limit=200&full=true' 'likes'
Add-Page 'https://huggingface.co/api/models?filter=gguf&sort=downloads&direction=-1&limit=200&full=true' 'downloads'
$terms = @('granite','nemotron','olmo','smollm','lfm','exaone','minimax','seed','apertus','plamo','minicpm','bailingmoe','ernie','hunyuan','glm','deepseek','mistral','phi','starcoder','cohere','falcon','jais','stablelm','internlm','arctic','dots','grovemoe','mamba','jamba','rwkv','pangu','arcee','maion','kimi','llada','dream','smallthinker','command-r','janus','gemma','coder','agent','tool')
foreach ($t in $terms) { Add-Page ('https://huggingface.co/api/models?filter=gguf&search=' + $t + '&sort=likes&direction=-1&limit=50&full=true') ('term:' + $t) }

$dedup = $all | Group-Object id | ForEach-Object { $_.Group[0] }
$dedup | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath 'E:\cipher-platform\research\hf-sweep-2026-12-07.json' -Encoding utf8
Write-Output ('SAVED_ROWS=' + @($dedup).Count)
Write-Output ('BY_SOURCE=' + (($dedup | Group-Object source | ForEach-Object { $_.Name + ':' + $_.Count }) -join ' '))

function Line($o) { ($o.date + ' | ' + $o.id + ' | dl=' + $o.dl + ' | lk=' + $o.likes + ' | ' + $o.lic + ' | ' + $o.hint + ' | q=' + $o.quants + ' | ' + $o.source) }

Write-Output '=== NEWEST (permissive or unknown licence, has gguf) ==='
$dedup | Where-Object { $_.quants -ne '' -and ($_.lic -match 'apache|mit|bsd|cc-by-4|other|none') } | Sort-Object date -Descending | Select-Object -First 70 | ForEach-Object { Write-Output (Line $_) }

Write-Output '=== TERM HITS (permissive licence only, top 3 per term by likes) ==='
$dedup | Where-Object { $_.source -like 'term:*' -and $_.lic -match 'apache|mit|bsd|cc-by-4' -and $_.quants -ne '' } | Group-Object source | ForEach-Object { $_.Group | Sort-Object likes -Descending | Select-Object -First 3 } | ForEach-Object { Write-Output (Line $_) }