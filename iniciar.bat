@echo off
title APOLLO - Antena Holografica
color 0B
chcp 65001 >nul

echo.
echo   ============================================
echo     A.P.O.L.L.O.  -  INICIALIZANDO ANTENA
echo   ============================================
echo.

echo [1/3] Verificando Node.js...
where node >nul 2>nul
if errorlevel 1 (
    echo.
    echo   ERRO: Node.js nao encontrado.
    echo   Instale em: https://nodejs.org
    echo.
    pause
    exit /b 1
)

echo [2/3] Liberando porta 4242 (matando processos antigos)...
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :4242 ^| findstr LISTENING') do (
    echo     Matando processo PID %%a...
    taskkill /PID %%a /F >nul 2>nul
)
timeout /t 1 /nobreak >nul

echo [3/3] Subindo a antena...
echo.
echo   Abra depois:  http://127.0.0.1:4242
echo   (versao antiga v6: http://127.0.0.1:4242/v6)
echo.
echo   Pressione Ctrl+C no terminal para desligar.
echo.

node server.cjs

pause