@echo off
chcp 65001 >nul
title PDV MAX — Servidor Local
cd /d "%~dp0.."

:: 1. Se a porta 3000 ja estiver rodando, apenas abre o navegador e encerra sem erro
powershell -NoProfile -Command "$c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3000); $c.Close(); exit 0 } catch { exit 1 }"
if %errorlevel% equ 0 (
  start "" http://localhost:3000/login
  exit /b 0
)

echo ========================================
echo   PDV MAX — Iniciando Servidor Local
echo ========================================

echo [1/3] Subindo banco de dados MySQL 8.0...
docker compose up -d --wait
if %errorlevel% neq 0 (
  echo [AVISO] Docker nao respondeu. Verifique se o Docker Desktop esta aberto ou se usa MySQL local.
)

if not exist ".next\BUILD_ID" (
  echo [2/3] Compilando versao de producao pela primeira vez...
  call npm run build
)

echo [3/3] Iniciando PDV MAX na porta 3000...
:: Aguarda a porta 3000 ficar pronta em segundo plano antes de abrir o navegador
start "" /min powershell -NoProfile -Command "for ($i=0; $i -lt 30; $i++) { $c = New-Object System.Net.Sockets.TcpClient; try { $c.Connect('127.0.0.1', 3000); $c.Close(); Start-Process 'http://localhost:3000/login'; break } catch { Start-Sleep -Milliseconds 500 } }"

call npm run start
