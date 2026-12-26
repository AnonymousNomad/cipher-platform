$l = Get-Content 'E:/cipher-platform/evidence/full-suite-20261223-post-cloud.log'
$l | Where-Object { $_ -match '^ℹ (tests|pass|fail|skipped|cancelled|todo) ' } | ForEach-Object { $_ }
'---fail---'
$l | Where-Object { $_ -match '^✖' } | Select-Object -First 8