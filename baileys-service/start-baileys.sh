#!/bin/bash

cd "$(dirname "$0")"

if curl -fsS http://127.0.0.1:8002 >/dev/null 2>&1; then
    echo "Baileys já está funcionando na porta 8002."
    echo "Nenhuma segunda instância será iniciada."
    exit 0
fi

if lsof -nP -iTCP:8002 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "ERRO: Porta 8002 ocupada por outro processo."
    exit 1
fi

echo "Iniciando Baileys..."
exec node server.js
