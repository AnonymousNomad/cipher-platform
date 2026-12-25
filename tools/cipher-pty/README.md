# cipher-pty

A tiny Windows ConPTY relay for Cipher's terminals (slice 3). It owns one pseudo
console and one child process, and relays bytes to its parent as JSON lines over
stdio. It has no NuGet dependencies - only the .NET shared framework and the
Windows console API.

## Build

```powershell
$env:NUGET_PACKAGES='C:\Users\Grey_\.nuget\packages-cipher'   # the default junction is dead on this machine
dotnet build tools/cipher-pty -c Release
```

Output: `tools/cipher-pty/bin/Release/net10.0/cipher-pty.exe` (bin/ and obj/ are not committed).

## Usage

```
cipher-pty --cols 100 --rows 30 --cwd <dir> -- <program> [args...]
```

## Protocol (one JSON object per line, UTF-8)

Parent -> helper:

| line | meaning |
| --- | --- |
| `{"type":"write","data":"<base64>"}` | write decoded bytes to the console input |
| `{"type":"resize","cols":N,"rows":M}` | resize the pseudo console (clamped 1..500 x 1..300) |
| `{"type":"close"}` | stop accepting input; the parent then terminates the helper |

Helper -> parent:

| line | meaning |
| --- | --- |
| `{"type":"output","data":"<base64>"}` | bytes read from the pseudo console |
| `{"type":"exit","code":N}` | the child process exited (emitted after the last output) |
| `{"type":"error","message":"...","code":N?}` | startup failure; the helper exits non-zero |

## Prompt

`cipher-prompt.ps1` draws the two-line Cipher prompt (Parrot's box shape, Cipher palette)
and is dot-sourced by pwsh / Windows PowerShell sessions opened for the operator.

## Provenance

Written for Cipher (2026-12-25) from Microsoft's CreatePseudoConsole documentation
pattern (CreatePipe -> CreatePseudoConsole -> PROC_THREAD_ATTRIBUTE_PSEUDOCONSOLE ->
EXTENDED_STARTUPINFO_PRESENT). same licence as the repository (see LICENSE and package.json).
