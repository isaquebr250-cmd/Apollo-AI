#!/bin/bash
# A.P.O.L.L.O. — sobe a antena e abre a interface holográfica (rodar no WSL)
cd "$(dirname "$0")" || exit 1

echo "[1/3] Matando processos antigos na porta 4242..."
fuser -k 4242/tcp >/dev/null 2>&1
cmd.exe /c "netstat -ano | findstr :4242" 2>/dev/null | awk '{print $5}' | sort -u | while read pid; do
  case "$pid" in
    ''|*[!0-9]*) continue ;;
    0) continue ;;
  esac
  cmd.exe /c "taskkill /PID $pid /F" >/dev/null 2>&1
done
sleep 1

echo "[2/3] Subindo a antena do A.P.O.L.L.O...."
nohup node server.cjs >/tmp/apollo-antena.log 2>&1 &
sleep 3

echo "[3/3] Abrindo a interface..."
# abre no Google Chrome — o reconhecimento de voz NÃO funciona no Brave/Firefox
if command -v google-chrome >/dev/null 2>&1; then
  nohup google-chrome --new-window "http://127.0.0.1:4242/v6" >/dev/null 2>&1 &
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://127.0.0.1:4242/v6" >/dev/null 2>&1 &
else
  cmd.exe /c "start http://127.0.0.1:4242/v6" >/dev/null 2>&1
fi
echo "✔ A.P.O.L.L.O. ONLINE — http://127.0.0.1:4242/v6"
echo "  log da antena: /tmp/apollo-antena.log"
