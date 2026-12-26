$l = Get-Content 'E:/cipher-platform/evidence/full-suite-20261222-post-r8-assets3d.log'
$l | Select-Object -Last 14
'--- summary ---'
$l | Where-Object { $_ -match '^ℹ (tests|pass|fail|skipped|cancelled|todo) ' } | ForEach-Object { $_ }
'--- fail lines ---'
$l | Where-Object { $_ -match '^✖' } | Select-Object -First 12 | ForEach-Object { $_ }