$l = Get-Content 'E:/cipher-platform/evidence/full-suite-20261223-post-bolt.log'
$l | Where-Object { $_ -match '^(ℹ|✓ |✖ )' -and $_ -match '(tests|pass|fail|skipped|cancelled) ' } | Select-Object -Last 8
'---fail lines---'
$l | Where-Object { $_ -match '^✖' } | Select-Object -First 8