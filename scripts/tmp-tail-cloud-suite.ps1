$f = 'E:/cipher-platform/evidence/full-suite-20261223-post-cloud.log'
if (Test-Path $f) { (Get-Item $f).Length; Get-Content $f -Tail 2 } else { 'no log' }