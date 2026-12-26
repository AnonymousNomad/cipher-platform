$f = 'E:/cipher-platform/evidence/full-suite-20261223-post-bolt.log'
if (Test-Path $f) { (Get-Item $f).Length; Get-Content $f -Tail 3 } else { 'no log yet' }