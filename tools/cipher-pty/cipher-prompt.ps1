# Cipher terminal prompt - Parrot's two-line box shape in the Cipher palette.
#   ┌─[operator@cipher]─[cwd]
#   └──╼ $
# Blue frame, pink name, dim cwd, green dollar - the same palette as the app.
function global:prompt {
    $e = [char]27
    $blue = "$e[38;2;57;197;230m"
    $pink = "$e[38;2;255;79;184m"
    $green = "$e[38;2;61;255;143m"
    $dim = "$e[38;2;124;135;148m"
    $reset = "$e[0m"
    $cwd = (Get-Location).Path
    if ($cwd.Length -gt 40) { $cwd = [char]0x2026 + $cwd.Substring($cwd.Length - 39) }
    $top = $blue + '┌─' + $reset + $pink + '[operator@cipher]' + $reset + $dim + '─[' + $cwd + ']' + $reset
    $bottom = $blue + '└──╼' + $reset + ' ' + $green + '$' + $reset + ' '
    return $top + [Environment]::NewLine + $bottom
}
