#!/bin/bash
# JARVIS — sobe a antena e abre a interface holográfica (rodar no WSL)
cd "/mnt/c/Users/isaqu/Downloads/JARVIS_backup_2026-08-13_234105" || exit 1

echo "[1/3] Matando processos antigos na porta 4242..."
cmd.exe /c "netstat -ano | findstr :4242" 2>/dev/null | awk '{print $5}' | sort -u | while read pid; do
  case "$pid" in
    ''|*[!0-9]*) continue ;;
    0) continue ;;
  esac
  cmd.exe /c "taskkill /PID $pid /F" >/dev/null 2>&1
done
sleep 1

echo "[2/3] Subindo a antena do JARVIS..."
powershell.exe -NoProfile -Command "Start-Process -WindowStyle Hidden -FilePath 'C:\\Program Files\\nodejs\\node.exe' -ArgumentList 'server.js' -WorkingDirectory 'C:\\Users\\isaqu\\Downloads\\JARVIS_backup_2026-08-13_234105'" >/dev/null 2>&1
sleep 4

echo "[3/3] Abrindo a interface..."
cmd.exe /c "start http://127.0.0.1:4242/" >/dev/null 2>&1
echo "✔ JARVIS ONLINE — http://127.0.0.1:4242"