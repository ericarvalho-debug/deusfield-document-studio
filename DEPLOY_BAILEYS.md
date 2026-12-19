# Deploy Definitivo do Baileys (WhatsApp) no Render

## 🎯 Objetivo
Fazer o WhatsApp funcionar **24/7 na nuvem**, independente do seu PC estar ligado ou não.

---

## 📋 Pré-requisitos
- Conta no [Render.com](https://render.com) (gratuito para starter)
- Repositório Git (GitHub/GitLab) com o código do `deusfiel`
- Backend já deployado como `backend-gygy.onrender.com`

---

## 🚀 Passo a Passo

### 1. Faça commit e push das mudanças
```bash
cd /Users/erijohnsondesousa/deusfiel
git add .
git commit -m "Deploy: Baileys sidecar no Render + configuração de produção"
git push origin main
```

### 2. No Dashboard do Render

#### A. Crie o serviço **deusfiel-baileys**
1. Acesse https://dashboard.render.com
2. **New +** → **Web Service**
3. Conecte seu repositório GitHub
4. Configure:
   - **Name**: `deusfiel-baileys`
   - **Root Directory**: `baileys-service`
   - **Runtime**: `Node`
   - **Build Command**: `npm ci`
   - **Start Command**: `node server.js`
   - **Plan**: `Starter` (grátis)
   - **Health Check Path**: `/health`

5. **Environment Variables** (adicione uma a uma):
   ```
   BAILEYS_INTERNAL_TOKEN = legalflow-baileys-2026
   BACKEND_WEBHOOK = https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys
   AUTH_DIR = /opt/render/project/src/auth_info
   KEEP_ALIVE_INTERVAL_MS = 25000
   CONNECT_TIMEOUT_MS = 120000
   CORS_ORIGIN = *
   ```

6. **Add Disk** (Persistência da sessão WhatsApp):
   - **Name**: `wa-auth-baileys`
   - **Mount Path**: `/opt/render/project/src/auth_info`
   - **Size**: `1 GB`

7. **Create Web Service** → Aguarde o deploy (~3-5 min)

#### B. Atualize o serviço **backend-gygy** (se já existe)
Adicione/atualize estas variáveis de ambiente:
```
BAILEYS_URL = https://deusfiel-baileys.onrender.com
BACKEND_WEBHOOK = https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys
```

#### C. Atualize o serviço **Frontend (deusfiel)**
Adicione estas variáveis de ambiente:
```
VITE_BACKEND_URL = https://backend-gygy.onrender.com
VITE_BAILEYS_URL = https://deusfiel-baileys.onrender.com
VITE_BAILEYS_INTERNAL_TOKEN = legalflow-baileys-2026
```

---

### 3. Conecte o WhatsApp (QR Code)

Após o deploy do `deusfiel-baileys` estar **Live**:

1. Acesse o painel admin: **https://deusfiel.onrender.com** (ou seu domínio)
2. Vá em **Integrações → WhatsApp**
3. Selecione a aba **Baileys**
4. Clique em **"Reconectar serviço"** (botão dourado)
5. Aguarde ~10 segundos → **QR Code aparece**
6. Escaneie com seu WhatsApp: **Configurações → Aparelhos conectados → Conectar aparelho**
7. Após conectar, clique em **"Usar Baileys como provedor principal"**

---

### 4. Teste

1. Envie uma mensagem de teste do seu WhatsApp para o número conectado
2. O robô (IA) deve responder automaticamente
3. Verifique no painel: **Integrações → WhatsApp → Diagnóstico** → tudo deve estar ✅ verde

---

## 🔧 Como funciona a persistência

| Componente | Onde fica | Sobrevive a restart? |
|------------|-----------|---------------------|
| Credenciais WhatsApp (auth_info) | **Disco persistente do Render** (1GB) | ✅ Sim |
| Processo Node.js (Baileys) | **Servidor Render** (sempre ligado) | ✅ Sim |
| Backend API | Servidor Render | ✅ Sim |
| Frontend | CDN Render / Static Site | ✅ Sim |

**Resultado**: Mesmo se você desligar o PC, formatar, trocar de máquina → o WhatsApp continua conectado e respondendo.

---

## 🆘 Troubleshooting

### "QR Code não aparece"
- Verifique logs do `deusfiel-baileys` no Render (aba **Logs**)
- Erro comum: `ECONNREFUSED` no webhook → confira se `BACKEND_WEBHOOK` está correto
- Clique em **"Reconectar serviço"** no painel WhatsApp

### "Sessão em uso em outro servidor" (conflicted)
- Só pode ter **1 instância Baileys** conectada por número
- Se rodou local antes: no painel WhatsApp clique **"Desconectar"** → depois **"Reconectar serviço"**
- O Render vai gerar QR novo

### "Backend não recebe mensagens"
- Confira se `BACKEND_WEBHOOK` no Baileys aponta para `https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys`
- Teste: `curl -X POST https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys -H "Content-Type: application/json" -d '{"token":"legalflow-baileys-2026","phone":"5511999999999","text":"teste"}'`

### "CORS error no frontend"
- No `deusfiel-baileys`, variável `CORS_ORIGIN = *` (ou coloque seu domínio exato: `https://deusfiel.onrender.com`)

---

## 📝 Variáveis Importantes (Resumo)

| Serviço | Variável | Valor |
|---------|----------|-------|
| **backend-gygy** | `BAILEYS_URL` | `https://deusfiel-baileys.onrender.com` |
| **backend-gygy** | `BACKEND_WEBHOOK` | `https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys` |
| **deusfiel-baileys** | `BACKEND_WEBHOOK` | `https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys` |
| **deusfiel-baileys** | `BAILEYS_INTERNAL_TOKEN` | `legalflow-baileys-2026` |
| **Frontend** | `VITE_BACKEND_URL` | `https://backend-gygy.onrender.com` |
| **Frontend** | `VITE_BAILEYS_URL` | `https://deusfiel-baileys.onrender.com` |
| **Frontend** | `VITE_BAILEYS_INTERNAL_TOKEN` | `legalflow-baileys-2026` |

---

## ✅ Checklist Final

- [ ] `deusfiel-baileys` deployado e **Live** no Render
- [ ] Disco persistente `wa-auth-baileys` criado e montado
- [ ] `backend-gygy` tem `BAILEYS_URL` apontando para o sidecar
- [ ] Frontend tem `VITE_BAILEYS_URL` e `VITE_BACKEND_URL` corretos
- [ ] QR Code escaneado e status **"Conectado ✅"**
- [ ] Botão **"Usar Baileys como provedor principal"** clicado
- [ ] Teste de mensagem funcionando (IA responde)
- [ ] Diagnóstico todo verde

---

## 💡 Dica Pro: Monitoramento

Adicione um **Cron Job** no Render (grátis) para pingar o `/health` a cada 10 min e evitar cold start no plano gratuito:

```yaml
# No render.yaml do baileys-service, adicione:
  - type: cron
    name: baileys-keepalive
    schedule: "*/10 * * * *"
    command: curl -sf https://deusfiel-baileys.onrender.com/health > /dev/null
```

---

**Pronto!** Seu WhatsApp agora roda 24/7 na nuvem 🎉