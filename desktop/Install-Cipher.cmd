@echo off
setlocal
rem Per-user Cipher installer. No elevation required. Extra arguments are
rem forwarded to Install-Cipher.ps1, e.g.:
rem   Install-Cipher.cmd -Uninstall
rem   Install-Cipher.cmd -Uninstall -DeleteUserData
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install-Cipher.ps1" %*
set RC=%errorlevel%
echo.
if not "%RC%"=="0" echo [Cipher] Installer exited with code %RC%.
pause
exit /b %RC%
