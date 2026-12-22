# Cipher desktop UIA helper â€” structured Windows UI Automation (read-first).
# Modes: apps | inspect | find | read | invoke | setvalue | wait
# Output: single JSON object on stdout. Errors are JSON, never silent.
param(
  [Parameter(Mandatory=$true)][string]$Mode,
  [int]$Pid2 = 0,
  [string]$Title = "",
  [string]$Name = "",
  [string]$AutomationId = "",
  [string]$ControlType = "",
  [string]$Value = "",
  [int]$Depth = 6,
  [int]$TimeoutMs = 5000
)
$ErrorActionPreference = 'Stop'
# Window titles are real user-visible text and routinely contain non-ASCII
# characters ("MicrosoftÂ® Edge", "Branch Â· â€¦"). MEASURED (2026-11-16): a
# window title came back as "Microsoft? Edge" when the helper ran under the
# daemon, and clean when it ran in an interactive console â€” the console code
# page, not the script, decided the bytes. The helper therefore writes its
# JSON as explicit UTF-8 bytes straight to the standard output stream, which
# is the only encoding path that does not depend on a console being attached.
function Write-JsonOut($obj) {
  $json = $obj | ConvertTo-Json -Depth 8 -Compress
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $stdout = [Console]::OpenStandardOutput()
  $stdout.Write($bytes, 0, $bytes.Length)
  $stdout.Flush()
}
function Out-Json($obj) { $obj | ConvertTo-Json -Depth 8 -Compress }
function Fail($code, $detail) { Write-JsonOut ( @{ ok = $false; error = $code; detail = $detail }); exit 0 }

try {
  Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop
  Add-Type -AssemblyName UIAutomationTypes -ErrorAction Stop
} catch { Fail 'UIA_UNAVAILABLE' $_.Exception.Message }

$auto = [System.Windows.Automation.AutomationElement]

function Find-Window {
  if ($Pid2 -gt 0) {
    $cond = New-Object System.Windows.Automation.PropertyCondition($auto::ProcessIdProperty, $Pid2)
  } elseif ($Title -ne "") {
    $cond = New-Object System.Windows.Automation.PropertyCondition($auto::NameProperty, $Title)
  } else { Fail 'NO_TARGET' 'provide Pid2 or Title' }
  $w = $auto::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, $cond)
  if (-not $w) { Fail 'WINDOW_NOT_FOUND' "no top-level window for pid=$Pid2 title='$Title'" }
  return $w
}

function El-Info($e, $depth) {
  $patterns = @()
  foreach ($p in $e.GetSupportedPatterns()) { $patterns += $p.ProgrammaticName }
  # The bounding rectangle in SCREEN coordinates is what lets a model target a
  # control by clicking its centre instead of guessing pixels (Phase A.3).
  $rect = $null
  try {
    $br = $e.Current.BoundingRectangle
    if ($br -and -not $br.IsEmpty) { $rect = @{ x = [int]$br.X; y = [int]$br.Y; width = [int]$br.Width; height = [int]$br.Height } }
  } catch { $rect = $null }
  @{
    name = $e.Current.Name
    control_type = $e.Current.ControlType.ProgrammaticName
    automation_id = $e.Current.AutomationId
    class_name = $e.Current.ClassName
    enabled = $e.Current.IsEnabled
    offscreen = $e.Current.IsOffscreen
    pid = $e.Current.ProcessId
    patterns = $patterns
    bounding_rectangle = $rect
    runtime_id = ($e.GetRuntimeId() -join '.')
    depth = $depth
  }
}

# BFS over the control view; returns the first element matching the selectors.
function Find-Target($root) {
  if ($AutomationId -eq "" -and $Name -eq "") { Fail 'NO_TARGET_SELECTOR' 'provide Name or AutomationId' }
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $queue = New-Object System.Collections.ArrayList
  [void]$queue.Add(@{ el = $root; d = 0 })
  while ($queue.Count -gt 0) {
    $item = $queue[0]; $queue.RemoveAt(0)
    $e = $item.el; $d = $item.d
    if ($AutomationId -ne "" -and $e.Current.AutomationId -eq $AutomationId) { return $e }
    if ($Name -ne "" -and $e.Current.Name -eq $Name) { return $e }
    if ($d -ge $Depth) { continue }
    $child = $walker.GetFirstChild($e)
    while ($child) {
      [void]$queue.Add(@{ el = $child; d = $d + 1 })
      $child = $walker.GetNextSibling($child)
    }
  }
  Fail 'ELEMENT_NOT_FOUND' "name='$Name' automation_id='$AutomationId' within depth $Depth"
}

switch ($Mode) {
  'apps' {
    $list = @()
    foreach ($p in Get-Process) {
      if ($p.MainWindowHandle -eq [IntPtr]::Zero) { continue }
      $list += @{ pid = $p.Id; process = $p.ProcessName; title = $p.MainWindowTitle }
    }
    Write-JsonOut ( @{ ok = $true; capability = 'uia'; windows = $list })
  }
  'inspect' {
    $w = Find-Window
    $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
    $out = @()
    $queue = New-Object System.Collections.ArrayList
    [void]$queue.Add(@{ el = $w; d = 0 })
    while ($queue.Count -gt 0) {
      $item = $queue[0]; $queue.RemoveAt(0)
      $e = $item.el; $d = $item.d
      $out += El-Info $e $d
      if ($d -lt $Depth) {
        $child = $walker.GetFirstChild($e)
        while ($child) {
          [void]$queue.Add(@{ el = $child; d = $d + 1 })
          $child = $walker.GetNextSibling($child)
        }
      }
    }
    Write-JsonOut ( @{ ok = $true; capability = 'uia'; window = (El-Info $w 0); elements = $out; count = $out.Count })
  }
  'find' {
    $w = Find-Window
    $t = Find-Target $w
    Write-JsonOut ( @{ ok = $true; capability = 'uia'; element = (El-Info $t 0) })
  }
  'read' {
    $w = Find-Window
    $t = Find-Target $w
    $value = $null; $pattern_read = $null
    try {
      $vp = $t.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
      $value = $vp.Current.Value; $pattern_read = 'ValuePattern'
    } catch {
      try {
        $tp = $t.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern)
        $value = $tp.Current.ToggleState.ToString(); $pattern_read = 'TogglePattern'
      } catch {
        try {
          $sp = $t.GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern)
          $value = $sp.Current.IsSelected.ToString(); $pattern_read = 'SelectionItemPattern'
        } catch { $value = $t.Current.Name; $pattern_read = 'name-fallback' }
      }
    }
    Write-JsonOut ( @{ ok = $true; capability = 'uia'; element = (El-Info $t 0); value = $value; pattern = $pattern_read })
  }
  'invoke' {
    $w = Find-Window
    $t = Find-Target $w
    try {
      $ip = $t.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern)
      $ip.Invoke()
      Write-JsonOut ( @{ ok = $true; capability = 'uia'; invoked = (El-Info $t 0) })
    } catch { Fail 'PATTERN_UNSUPPORTED' "element does not support InvokePattern: $($_.Exception.Message)" }
  }
  'setvalue' {
    if ($Value -eq "") { Fail 'NO_VALUE' 'provide -Value' }
    $w = Find-Window
    $t = Find-Target $w
    try {
      $vp = $t.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
      $vp.SetValue($Value)
      Write-JsonOut ( @{ ok = $true; capability = 'uia'; set = (El-Info $t 0); value = $Value })
    } catch { Fail 'PATTERN_UNSUPPORTED' "element does not support ValuePattern: $($_.Exception.Message)" }
  }
  'wait' {
    $deadline = (Get-Date).AddMilliseconds($TimeoutMs)
    while ((Get-Date) -lt $deadline) {
      if ($Pid2 -gt 0) {
        $cond = New-Object System.Windows.Automation.PropertyCondition($auto::ProcessIdProperty, $Pid2)
        $w = $auto::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, $cond)
        if ($w) { Write-JsonOut ( @{ ok = $true; capability = 'uia'; window = (El-Info $w 0); waited_ms = $TimeoutMs }); exit 0 }
      } else { Fail 'NO_TARGET' 'provide Pid2' }
      Start-Sleep -Milliseconds 200
    }
    Fail 'WAIT_TIMEOUT' "window not found within ${TimeoutMs}ms"
  }
  default { Fail 'UNKNOWN_MODE' $Mode }
}
