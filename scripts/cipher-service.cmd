@echo off
rem Cipher — persistent daemon launcher.
rem
rem Run by the scheduled task "Cipher". The daemon is a long-lived service:
rem it must survive the death of whatever shell started it, and it must come
rem back after a logon without anyone remembering to press a button.
rem
rem It runs as the standard user, never elevated: the privilege boundary
rem (see the workshop authority tiers) is that Cipher's own process holds no
rem privileges the model could borrow.
rem
rem Output is captured so a boot failure is visible instead of silent.

cd /d E:\pc-manager
"E:\nodejs\node-v26.4.0-win-x64\node.exe" src/main.mjs >> E:\CipherHome\state\cipher-service.log 2>&1
