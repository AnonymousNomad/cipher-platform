$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'
$H = @{ 'User-Agent' = 'cipher-platform-research/1.0' }

try {
  $t = Invoke-RestMethod -Uri 'https://huggingface.co/api/models?filter=gguf&sort=createdAt&direction=-1&limit=3&full=true&expand[]=gguf' -Headers $H -TimeoutSec 60
  Write-Output ('COMBINED_PROPS=' + (($t[0].PSObject.Properties.Name) -join ','))
  Write-Output ('SAMPLE=' + $t[0].id + ' gguf.total=' + $t[0].gguf.total)
} catch { Write-Output ('COMBINED_FAIL: ' + $_.Exception.Message) }

function Sweep {
  param([string]$Url, [string]$Label, [int]$Cap, [double]$MinGb = 1.0, [double]$MaxGb = 9.5)
  try { $r = Invoke-RestMethod -Uri $Url -Headers $H -TimeoutSec 150 }
  catch { Write-Output ($Label + ' FAILED: ' + $_.Exception.Message); return }
  $rows = @()
  foreach ($m in $r) {
    if ($m.id -match 'qwen') { continue }
    if (-not $m.gguf) { continue }
    $gb = [math]::Round($m.gguf.total / 1GB, 2)
    if ($gb -lt $MinGb -or $gb -gt $MaxGb) { continue }
    $lic = (@($m.tags | Where-Object { $_ -like 'license:*' }) -join ',')
    if (-not $lic) { $lic = 'none' }
    $rows += [pscustomobject]@{
      date = ([datetime]$m.createdAt).ToString('yyyy-MM-dd')
      id = $m.id; dl = $m.downloads; lk = $m.likes; lic = $lic; gb = $gb
    }
  }
  Write-Output ('--- ' + $Label + ' : ' + $rows.Count + ' qualifying of ' + @($r).Count + ' fetched ---')
  $rows | Sort-Object date -Descending | Select-Object -First $Cap | ForEach-Object {
    Write-Output ($_.date + ' | ' + $_.id + ' | dl=' + $_.dl + ' | lk=' + $_.lk + ' | ' + $_.lic + ' | ' + $_.gb + 'GB')
  }
}

Sweep -Url 'https://huggingface.co/api/models?filter=gguf&sort=createdAt&direction=-1&limit=300&full=true&expand[]=gguf' -Label 'NEWEST-300' -Cap 55
Sweep -Url 'https://huggingface.co/api/models?filter=gguf&sort=likes&direction=-1&limit=300&full=true&expand[]=gguf' -Label 'MOST-LIKED-300' -Cap 40

$terms = @('granite','nemotron','olmo','smollm','lfm','exaone','minimax','seed','apertus','plamo','minicpm','bailingmoe','ernie','hunyuan','glm','deepseek','mistral','phi','starcoder','cohere','falcon','jais','stablelm','internlm','arctic','dots','grovemoe','mamba','jamba','rwkv','pangu','arcee','maion','kimi','llada','dream','smallthinker','command-r','janus','gemma')
foreach ($term in $terms) {
  $u = 'https://huggingface.co/api/models?filter=gguf&search=' + $term + '&sort=likes&direction=-1&limit=80&full=true&expand[]=gguf'
  Sweep -Url $u -Label ('TERM:' + $term) -Cap 4
}