@echo off
chcp 65001 >nul
title PDV MAX — Instalacao Inicial do Cliente
cd /d "%~dp0.."

echo ==================================================
echo   PDV MAX — Instalacao Completa para Novo Cliente
echo ==================================================

if not exist ".env" (
  copy ".env.example" ".env" >nul
  powershell -NoProfile -Command "$bytes = New-Object byte[] 32; $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create(); $rng.GetBytes($bytes); $rng.Dispose(); $secret = -join ($bytes | ForEach-Object { $_.ToString('x2') }); $content = Get-Content '.env' -Raw; $content = $content -replace 'JWT_SECRET=\"[^\"]*\"', ('JWT_SECRET=\"' + $secret + '\"'); Set-Content '.env' $content -NoNewline"
  echo [OK] Arquivo .env criado com chave JWT_SECRET exclusiva desta loja.
)

echo [1/5] Instalando dependencias...
call npm install
if %errorlevel% neq 0 goto :erro

echo [2/5] Subindo MySQL 8.0 (Docker)...
docker compose up -d --wait
if %errorlevel% neq 0 (
  echo [ERRO] Abra o Docker Desktop antes de rodar a instalacao.
  goto :erro
)

echo [3/5] Criando tabelas e dados iniciais...
call npm run db:migrate
if %errorlevel% neq 0 goto :erro
call npm run db:seed
if %errorlevel% neq 0 goto :erro

echo [4/5] Compilando build de producao...
call npm run build
if %errorlevel% neq 0 goto :erro

echo [5/5] Criando atalho "PDV MAX" na Area de Trabalho...
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\PDV MAX.lnk'); $s.TargetPath = '%CD%\scripts\iniciar-pdv.bat'; $s.WorkingDirectory = '%CD%'; $s.Save()"

echo.
echo ==================================================
echo   INSTALACAO CONCLUIDA COM SUCESSO!
echo   Clique no atalho "PDV MAX" na Area de Trabalho.
echo ==================================================
pause
exit /b 0

:erro
echo.
echo [FALHA] A instalacao foi interrompida. Verifique a mensagem acima.
pause
exit /b 1
