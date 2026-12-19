#!/bin/bash
# ============================================================
# Oracle Cloud Free Tier - Bootstrap Script para deusfiel
# Instala: Docker, Ollama (modelos), fcc-server, Cloudflare Tunnel
# Uso: Cole no campo "Cloud-init" / "User data" ao criar a instância ARM
# Ou rode via SSH: curl -fsSL <url> | bash
# ============================================================

set -euo pipefail

export DEBIAN_FRONTEND=noninteractive
LOG="/var/log/deusfiel-bootstrap.log"
exec > >(tee -a "$LOG") 2>&1

echo "=== $(date) Iniciando bootstrap deusfiel ==="

# ------------------------------------------------------------------
# 1. Atualiza sistema e instala dependências base
# ------------------------------------------------------------------
apt-get update -y
apt-get install -y \
    ca-certificates curl gnupg lsb-release jq \
    docker.io docker-compose-plugin \
    cloudflared

# ------------------------------------------------------------------
# 2. Configura Docker
# ------------------------------------------------------------------
usermod -aG docker ubuntu
systemctl enable --now docker

# ------------------------------------------------------------------
# 3. Instala Ollama (systemd service nativo)
# ------------------------------------------------------------------
curl -fsSL https://ollama.com/install.sh | sh

# Configura para ouvir em 0.0.0.0 (não só localhost)
mkdir -p /etc/systemd/system/ollama.service.d
cat > /etc/systemd/system/ollama.service.d/override.conf <<'EOF'
[Service]
Environment="OLLAMA_HOST=0.0.0.0:11434"
Environment="OLLAMA_KEEP_ALIVE=10m"
Environment="OLLAMA_NUM_PARALLEL=2"
Environment="OLLAMA_MAX_LOADED_MODELS=2"
EOF

systemctl daemon-reload
systemctl enable --now ollama

# Aguarda Ollama subir
echo "Aguardando Ollama ficar pronto..."
for i in {1..30}; do
    if curl -sf http://localhost:11434/api/tags >/dev/null; then
        echo "Ollama OK"
        break
    fi
    sleep 2
done

# ------------------------------------------------------------------
# 4. Baixa modelos (escolha leve + médio para caber em 24 GB RAM)
# ------------------------------------------------------------------
# Modelos recomendados para 24 GB: qwen2.5:3b-instruct (2 GB) + gemma4:12b (8 GB) = ~10 GB VRAM/RAM
# Se quiser só um, comente a linha do gemma4:12b
ollama pull qwen2.5:3b-instruct
ollama pull gemma4:12b

# Warm-up (carrega na memória)
ollama run qwen2.5:3b-instruct "Responda apenas OK" --verbose 2>/dev/null || true
ollama run gemma4:12b "Responda apenas OK" --verbose 2>/dev/null || true

# ------------------------------------------------------------------
# 5. fcc-server (Docker) - AJUSTE A IMAGEM ABAIXO
# ------------------------------------------------------------------
# SUBSTITUA 'sua-imagem-fcc:latest' pela sua imagem real no Docker Hub/GHCR
# Se for build local, faça docker build e push antes, ou use docker load
FCC_IMAGE="${FCC_IMAGE:-ghcr.io/edhstore159-arch/fcc-server:latest}"

docker pull "$FCC_IMAGE" || echo "AVISO: não conseguiu pull da imagem fcc-server. Faça push antes ou build local."

docker run -d \
    --name fcc-server \
    --restart unless-stopped \
    -p 8082:8082 \
    -e FCC_AUTH_TOKEN="${FCC_AUTH_TOKEN:-freecc}" \
    -e FCC_MODEL="${FCC_MODEL:-claude-sonnet-4-5}" \
    "$FCC_IMAGE" || echo "AVISO: container fcc-server não subiu. Verifique imagem e logs."

# ------------------------------------------------------------------
# 6. Cloudflare Tunnel (cloudflared como systemd service)
# ------------------------------------------------------------------
# ESTES VALORES DEVEM SER PREENCHIDOS APÓS CRIAR O TÚNEL:
# cloudflared tunnel login
# cloudflared tunnel create deusfiel
# cloudflared tunnel route dns deusfiel ollama.seudominio.com
# cloudflared tunnel route dns deusfiel fcc.seudominio.com
# Pegue o TUNNEL_ID e o arquivo credentials.json

TUNNEL_ID="${TUNNEL_ID:-}"           # Ex: a1b2c3d4-e5f6-7890-abcd-ef1234567890
TUNNEL_DOMAIN_OLLAMA="${TUNNEL_DOMAIN_OLLAMA:-ollama.seudominio.com}"
TUNNEL_DOMAIN_FCC="${TUNNEL_DOMAIN_FCC:-fcc.seudominio.com}"

if [[ -n "$TUNNEL_ID" ]]; then
    mkdir -p /home/ubuntu/.cloudflared /etc/cloudflared

    # O arquivo credentials.json deve ser colocado em /home/ubuntu/.cloudflared/<TUNNEL_ID>.json
    # Ou cole o conteúdo base64 abaixo e descomente:
    # echo "<BASE64_CREDENTIALS>" | base64 -d > /home/ubuntu/.cloudflared/${TUNNEL_ID}.json

    cat > /etc/cloudflared/config.yml <<EOF
tunnel: ${TUNNEL_ID}
credentials-file: /home/ubuntu/.cloudflared/${TUNNEL_ID}.json
ingress:
  - hostname: ${TUNNEL_DOMAIN_OLLAMA}
    service: http://localhost:11434
    originRequest:
      noTLSVerify: true
  - hostname: ${TUNNEL_DOMAIN_FCC}
    service: http://localhost:8082
    originRequest:
      noTLSVerify: true
  - service: http_status:404
EOF

    chown -R ubuntu:ubuntu /home/ubuntu/.cloudflared
    cloudflared service install
    systemctl enable --now cloudflared
else
    echo "=== TUNNEL_ID não configurado. Configure manualmente após criar o túnel ==="
    echo "1. cloudflared tunnel login"
    echo "2. cloudflared tunnel create deusfiel"
    echo "3. cloudflared tunnel route dns deusfiel ollama.seudominio.com"
    echo "4. cloudflared tunnel route dns deusfiel fcc.seudominio.com"
    echo "5. Edite /etc/cloudflared/config.yml com o TUNNEL_ID"
    echo "6. systemctl enable --now cloudflared"
fi

# ------------------------------------------------------------------
# 7. Firewall (ufw) - abre portas necessárias
# ------------------------------------------------------------------
ufw allow 22/tcp    # SSH
ufw allow 11434/tcp # Ollama (apenas se quiser acesso direto, senão comente)
ufw allow 8082/tcp  # fcc-server (apenas se quiser acesso direto)
ufw --force enable

# ------------------------------------------------------------------
# 8. Health check endpoint (opcional, para monitoramento)
# ------------------------------------------------------------------
cat > /usr/local/bin/health-check <<'EOF'
#!/bin/bash
echo "=== Health Check $(date) ==="
echo "Ollama:" && curl -sf http://localhost:11434/api/tags | jq -r '.models[].name' | head -5
echo "fcc-server:" && curl -sf http://localhost:8082/health || echo "DOWN"
echo "Cloudflared:" && systemctl is-active cloudflared
echo "Docker:" && docker ps --format "table {{.Names}}\t{{.Status}}"
EOF
chmod +x /usr/local/bin/health-check

# ------------------------------------------------------------------
# 9. Log final
# ------------------------------------------------------------------
echo "=== $(date) Bootstrap concluído ==="
echo "Logs em: $LOG"
echo ""
echo "PRÓXIMOS PASSOS MANUAIS:"
echo "1. Crie túnel Cloudflare: cloudflared tunnel login && cloudflared tunnel create deusfiel"
echo "2. Adicione DNS: cloudflared tunnel route dns deusfiel ollama.seudominio.com fcc.seudominio.com"
echo "3. Copie credentials.json para /home/ubuntu/.cloudflared/<TUNNEL_ID>.json"
echo "4. Edite /etc/cloudflared/config.yml com TUNNEL_ID"
echo "5. systemctl restart cloudflared"
echo "6. Teste: curl https://ollama.seudominio.com/api/tags"
echo "7. Atualize .env do frontend com OLLAMA_URL=https://ollama.seudominio.com FCC_BASE_URL=https://fcc.seudominio.com"