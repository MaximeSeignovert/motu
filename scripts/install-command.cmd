@echo off
rem Lanceur de l'installeur de commande : contourne la politique d'execution
rem PowerShell, qui bloque par defaut les scripts non signes.
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install-command.ps1" %*
endlocal
