param([string]$Source,[string]$Output,[string]$Tag,[string]$Device='vulkan',[string]$Pipeline='512',[string]$Texture='true',[string]$TextureResolution='',[string]$TextureSize='',[string]$Rid='runtime\lux3d-vulkan')
$ErrorActionPreference = 'Stop'
$root = 'L:\NGDS-3DGen'
if ($Device -eq 'cuda') { $env:PATH = "$root\runtime\cudart;" + $env:PATH }
$logDir = Join-Path $root 'work\logs'; New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir ("$Tag.log"); $err = Join-Path $logDir ("$Tag.err.log")
New-Item -ItemType Directory -Force -Path (Split-Path $Output) | Out-Null
$argsList = @('run','trellis2','--device',$Device,'--model-path',"$root\downloads\trellis2-q4_k.gguf",'--source',$Source,'--output',$Output,'--pipeline-type',$Pipeline,'--steps','12','--texture',$Texture,'--seed','42')
if ($TextureResolution -ne '') { $argsList += @('--texture-resolution',$TextureResolution) }
if ($TextureSize -ne '') { $argsList += @('--texture-size',$TextureSize) }
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$p = Start-Process -FilePath (Join-Path $root ("$Rid\lux3d-cli.exe")) -ArgumentList $argsList -PassThru -NoNewWindow -RedirectStandardOutput $log -RedirectStandardError $err
$peakVram = 0; $peakRamMb = 0
while (-not $p.HasExited) {
  try { $v = (& nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits) -join ' '; $n = [int](($v.Trim() -split '\s+')[0]); if ($n -gt $peakVram) { $peakVram = $n } } catch {}
  try { if (-not $p.HasExited) { $p.Refresh(); $ws = [math]::Round($p.WorkingSet64 / 1MB); if ($ws -gt $peakRamMb) { $peakRamMb = $ws } } } catch {}
  Start-Sleep -Milliseconds 1500
}
$sw.Stop(); $p.WaitForExit()
$exists = Test-Path $Output
$res = [pscustomobject]@{ tag = $Tag; device = $Device; source = $Source; output = $Output; exit = $p.ExitCode; wall_ms = $sw.ElapsedMilliseconds; peak_vram_mib = $peakVram; peak_ram_mb = $peakRamMb; output_exists = $exists; output_bytes = $(if ($exists) { (Get-Item $Output).Length } else { 0 }); log = $log }
$res | ConvertTo-Json | Set-Content (Join-Path $logDir ("$Tag.metrics.json")) -Encoding UTF8
$res | ConvertTo-Json -Compress