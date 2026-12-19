#!/bin/bash
# Script rápido para preparar e fazer deploy do Baileys no Render

set -e

echo "🚀 Preparando deploy do Baileys WhatsApp Sidecar"
echo "=================================================="

# 1. Verificar se está no diretório correto
if [ ! -f "baileys-service/package.json" ]; then
    echo "❌ Execute este script na raiz do projeto deusfiel"
    exit 1
fi

# 2. Verificar git status
echo "📋 Status do Git:"
git status --short

# 3. Verificar se há mudanças não commitadas
if [ -n "$(git status --porcelain)" ]; then
    echo ""
    echo "📝 Commitando mudanças..."
    git add .
    git commit -m "Deploy: Baileys sidecar no Render + configuração de produção

- Adicionado render.yaml para baileys-service (serviço separado 24/7)
- Atualizado backend/render.yaml com BAILEYS_URL e BACKEND_WEBHOOK
- Criado frontend/.env.production com URLs de produção
- Disco persistente para auth_info (sessão WhatsApp sobrevive a restart)
- Token interno compartilhado: legalflow-baileys-2026"
fi

# 4. Push
echo ""
echo "📤 Enviando para o GitHub..."
git push origin main

echo ""
echo "✅ Código enviado! Agora configure no Render:"
echo ""
echo "1️⃣  Acesse https://dashboard.render.com"
echo "2️⃣  New + → Web Service → Conecte seu repo"
echo "3️⃣  Configure:"
echo "    Name: deusfiel-baileys"
echo "    Root Dir: baileys-service"
echo "    Build: npm ci"
echo "    Start: node server.js"
echo "    Health: /health"
echo "    Plan: Starter (grátis)"
echo ""
echo "4️⃣  Environment Variables:"
echo "    BAILEYS_INTERNAL_TOKEN=legalflow-baileys-2026"
echo "    BACKEND_WEBHOOK=https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys"
echo "    AUTH_DIR=/opt/render/project/src/auth_info"
echo "    KEEP_ALIVE_INTERVAL_MS=25000"
echo "    CONNECT_TIMEOUT_MS=120000"
echo "    CORS_ORIGIN=*"
echo ""
echo "5️⃣  Add Disk:"
echo "    Name: wa-auth-baileys"
echo "    Mount: /opt/render/project/src/auth_info"
echo "    Size: 1 GB"
echo ""
echo "6️⃣  Deploy! (3-5 min)"
echo ""
echo "7️⃣  Depois: Painel WhatsApp → Aba Baileys → 'Reconectar serviço' → Escanear QR"
echo ""
echo "📖 Guia completo: cat DEPLOY_BAILEYS.md"