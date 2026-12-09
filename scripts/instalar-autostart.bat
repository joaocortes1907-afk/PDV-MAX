@echo off
chcp 65001 >nul
title PDV MAX — Configurar Inicializacao Automatica
cd /d "%~dp0.."

echo Criando atalho na pasta Inicializar do Windows...
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $startup = [Environment]::GetFolderPath('Startup'); $s = $ws.CreateShortcut($startup + '\PDV MAX.lnk'); $s.TargetPath = '%CD%\scripts\iniciar-pdv.bat'; $s.WorkingDirectory = '%CD%'; $s.WindowStyle = 7; $s.Save()"

echo [OK] PDV MAX configurado para iniciar automaticamente ao ligar o Windows!
pause
