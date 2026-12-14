param(
  [Parameter(Mandatory=$true)][string]$Text,
  [int]$Rate = 0,
  [int]$Volume = 90,
  [string]$Voice = ''
)
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($Voice) { try { $s.SelectVoice($Voice) } catch { } }
$s.Rate = [math]::Max(-10, [math]::Min(10, $Rate))
$s.Volume = [math]::Max(0, [math]::Min(100, $Volume))
$s.Speak($Text)
$s.Dispose()
