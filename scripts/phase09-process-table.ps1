# THE PROCESS TABLE.
#
# The creation time is the IDENTITY of a process: a pid on its own can be
# recycled, and a recycled pid silently takes another process's connections
# with it. So every row carries the creation time, read as a UTC ISO string
# BY THIS PROBE: the raw CIM value expands as 'Friday, December 11, 2026
# 4:16:19 PM', and a parser written against any other shape silently returns
# an EMPTY table.
#
# The delimiter is a character Windows forbids in a file name, so no process
# name can break a row.
Get-CimInstance Win32_Process | ForEach-Object {
  $created = ''
  try { $created = $_.CreationDate.ToUniversalTime().ToString('o') } catch { $created = '' }
  Write-Output (([string]$_.ProcessId) + '|' + ([string]$_.ParentProcessId) + '|' + ([string]$_.Name) + '|' + $created)
}
