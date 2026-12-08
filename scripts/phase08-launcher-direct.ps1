$ErrorActionPreference = 'Continue'
# Run the launcher DIRECTLY, with a hard timeout, and print everything it wrote.
# A hang must still return an answer, so the launch runs as a job with a deadline.
$launcher = 'E:\pc-manager\src\sandbox\appcontainer-launcher.ps1'
$job = Start-Job -ScriptBlock {
  param($path)
  & 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe' -NoProfile -NonInteractive -ExecutionPolicy Bypass -File $path -Command 'echo inside-ok > inside.txt & type inside.txt' -ContainerName 'cipher-sandbox-direct' -TimeoutSeconds 10 *>&1
} -ArgumentList $launcher

$finished = Wait-Job -Job $job -Timeout 45
if ($finished) { Write-Output 'JOB_FINISHED' } else { Write-Output 'JOB_TIMED_OUT'; Stop-Job -Job $job }
$output = Receive-Job -Job $job 2>&1
Remove-Job -Job $job -Force
Write-Output ('LINES=' + @($output).Count)
$output | Select-Object -First 80 | ForEach-Object { Write-Output ('| ' + $_) }

Write-Output '--- leftovers ---'
Get-ChildItem -Path (Join-Path $env:LOCALAPPDATA 'Packages') -Directory -Filter 'cipher-sandbox-*' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
