# DeusFiel 24h na nuvem (sem ngrok, sem computador ligado)

Como fica:
- **Painel**: Render (site estático `deusfiel-frontend`)
- **Backend / IA**: Render (`backend-gygy`)
- **WhatsApp (Baileys + QR Code)**: Railway (pasta `baileys-service`)
- **Sessão do WhatsApp**: disco (volume) da Railway — não usa mais espaço do Supabase
- **Dados do painel**: Supabase

## 1. Railway (serviço do WhatsApp)
1. O serviço da Railway usa o repositório `edhstore159-arch/baileys-whatsapp` (branch `main`, Root Directory vazio). A pasta `baileys-service` aqui é uma cópia igual.
2. **Settings → Networking → Generate Domain**. Copie o endereço (ex: `https://deusfiel-baileys.up.railway.app`).
3. **Variables**:

| Variável | Valor |
|---|---|
| `AUTH_DIR` | `/data/auth_info` |
| `BAILEYS_INTERNAL_TOKEN` | uma senha nova inventada por você (ex: `df-2026-xyz123`) |
| `BACKEND_WEBHOOK` | `https://backend-gygy.onrender.com/api/whatsapp/webhook/baileys` |
| `CORS_ORIGIN` | endereço do painel (ex: `https://deusfieloficial.onrender.com`) ou `*` |

Não crie `PORT`: a Railway define sozinha.

4. **Volume** (para não pedir QR de novo a cada reinício): no serviço, clique com o botão direito → **Attach Volume** → Mount path `/data` (1 GB basta, custo de centavos).
   Sem volume funciona, mas após cada reinício/deploy da Railway será preciso escanear um novo QR.
   (Opcional: `AUTH_STORAGE=supabase` volta a salvar no Supabase — não recomendado enquanto o Supabase estiver lotado.)

## 2. Render – backend `backend-gygy` → Environment
| Variável | Valor |
|---|---|
| `RENDER_DISABLE_BAILEYS_SPAWN` | `true` |
| `BAILEYS_URL` | endereço da Railway (passo 1.2) |
| `BAILEYS_INTERNAL_TOKEN` | a mesma senha da Railway |
| `SUPABASE_URL` | `https://uzzbgjwpfxokagrvmdoa.supabase.co` |
| `SUPABASE_ANON_KEY` | chave *anon* do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | chave *service_role* do Supabase |
| `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `EMERGENT_API_KEY` | suas chaves de IA (NOVAS) |

Apague `OLLAMA_URL` e `FCC_BASE_URL` se apontarem para ngrok.

## 3. Render – painel `deusfiel-frontend` → Environment
| Variável | Valor |
|---|---|
| `VITE_BACKEND_URL` | `https://backend-gygy.onrender.com` |
| `VITE_SUPABASE_URL` | `https://uzzbgjwpfxokagrvmdoa.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | chave *anon* do Supabase |

O navegador chama o backend; somente o backend encaminha solicitações para a Railway usando `BAILEYS_URL` e `BAILEYS_INTERNAL_TOKEN`. Não configure o endereço nem o token da Railway como variáveis `VITE_*`.

Apague `VITE_OLLAMA_URL` se apontar para ngrok. Depois: **Manual Deploy → Clear build cache & deploy** (variáveis `VITE_` só valem após novo build).

## 4. Primeiro QR Code
1. Abra o painel → **WhatsApp** → provedor **Baileys**.
2. Clique **Reconectar**. Em poucos segundos o QR aparece (atualiza sozinho a cada 5s).
3. No celular: WhatsApp → **Aparelhos conectados → Conectar aparelho** → escaneie.
4. Status muda para **Conectado**. Clique **Usar Baileys como provedor principal (com Robô IA)**.

## IA sem o `fcc-server` do computador
O `fcc-server` (porta 8082) só funciona com o Mac ligado. Na nuvem ele não é necessário:
- **Backend (Render)**: a IA do WhatsApp usa Supabase `chat-ai` → NVIDIA (Nemotron) → OpenRouter → Pollinations, direto na nuvem. Deixe `FCC_ENABLED` vazio/apagado.
- **Supabase Edge Functions**: o modelo "Claude FCC" agora cai automaticamente no Nemotron da NVIDIA quando não há FCC público.
  1. Supabase → Edge Functions → **Secrets**: `NVIDIA_NIM_API_KEY` = sua chave NVIDIA (nova). Apague `FCC_BASE_URL` e `OLLAMA_URL` se forem ngrok.
  2. Publique as funções atualizadas: `supabase functions deploy multi-model-chat chat-ai` (ou pelo Lovable/painel do Supabase).

## Supabase lotado
A sessão antiga do WhatsApp ocupava muitas linhas na tabela `wa_auth_state`. Como agora ela fica na Railway, pode liberar espaço:
Supabase → **SQL Editor** → rode `delete from wa_auth_state;` (apaga só a sessão antiga do WhatsApp; os dados do painel ficam).
Depois veja em **Settings → Usage** qual limite estourou (banco, tráfego ou chamadas de funções).

## Manter acordado
A Railway chama o backend da Render a cada 10 min (`/api/health`), então a Render gratuita não dorme.
Se uma mensagem chegar com o backend acordando, a Railway tenta reenviar até 4 vezes.

## Segurança – FAÇA AGORA
Chaves que estavam escritas no GitHub (`render.yaml`, docs) devem ser **trocadas por novas**:
- NVIDIA/Nemotron (`nvapi-...`) → build.nvidia.com
- Emergent (`sk-emergent-...`) → painel Emergent
- OpenRouter (`sk-or-v1-...`) → openrouter.ai
- Token interno `legalflow-baileys-2026` → use a senha nova dos passos acima.
O histórico do Git ainda guarda as chaves antigas; por isso trocá-las é obrigatório.

## Problemas comuns
- **"Falha de autenticação do serviço"** → `BAILEYS_INTERNAL_TOKEN` do backend não corresponde ao token configurado na Railway.
- **"Não foi possível alcançar o serviço Baileys"** → confirme `BAILEYS_URL` no backend e verifique se o serviço Railway está ativo.
- **"Sessão em uso em outro servidor"** → algum outro serviço (antigo na Render ou no seu PC) ainda está com o WhatsApp. Desligue-o e clique **Reconectar**.
