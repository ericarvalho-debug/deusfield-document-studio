# Configuração de Chaves de API - Resumo

## ✅ Já Configuradas (no arquivo `.env`)

| Chave | Status | Valor |
|-------|--------|-------|
| `EMERGENT_API_KEY` | ✅ Configurada | `(configure no painel da Render)` |
| `OPENROUTER_API_KEY` | ✅ Configurada | `(configure no painel da Render)` |
| `VITE_EMERGENT_API_KEY` | ✅ Configurada | `(configure no painel da Render)` |

---

## ❌ Chaves Faltando - Links para Cadastro

### 1. **Nemotron (NVIDIA NIM)** - Para modelo `nvidia/nemotron-3-super-120b-a12b`

**Onde obter:**
- **NVIDIA NIM API (Recomendado)**: https://integrate.api.nvidia.com
- **NVIDIA Build (NIM Catalog)**: https://build.nvidia.com/nim

**Como configurar:**
1. Acesse https://integrate.api.nvidia.com
2. Faça login com sua conta NVIDIA (ou crie uma)
3. Vá em "API Keys" ou "Get API Key"
4. Crie uma nova chave
5. Adicione ao `.env`:
   ```env
   NVIDIA_NIM_API_KEY=nvapi-sua-chave-aqui
   VITE_NEMOTRON_API_KEY=nvapi-sua-chave-aqui
   ```

**Nota:** O modelo Nemotron é acessado via NVIDIA NIM API direta (sem ngrok) no edge function `multi-model-chat`.

---

### 2. **ChatGPT / OpenAI** - Para modelos GPT-4o, GPT-4, GPT-3.5, DALL-E, gpt-image-1

**Onde obter:**
- **OpenAI Platform**: https://platform.openai.com/api-keys

**Como configurar:**
1. Acesse https://platform.openai.com/api-keys
2. Faça login na sua conta OpenAI
3. Clique em "Create new secret key"
4. Dê um nome (ex: "DeusFiel - Document Builder")
5. Copie a chave (começa com `sk-`)
6. Adicione ao `.env`:
   ```env
   OPENAI_API_KEY=sk-sua-chave-aqui
   ```

**Importante:** A chave OpenAI é necessária para:
- Geração de imagens via `gpt-image-1` (fallback no nano-banana)
- Edição de imagens com referências
- Modelos GPT via Emergent (que usa Vertex AI por baixo)

---

### 3. **Gemini (Google AI Studio)** - Para Nano Banana direto (image generation/editing)

**Onde obter:**
- **Google AI Studio**: https://aistudio.google.com/apikey

**Como configurar:**
1. Acesse https://aistudio.google.com/apikey
2. Faça login com conta Google
3. Crie uma nova chave de API
4. Adicione ao `.env`:
   ```env
   GEMINI_API_KEY=sua-chave-aqui
   ```

**Nota:** O plano gratuito tem limite de cota diária (HTTP 429). Para uso contínuo, ative "pay-as-you-go" no projeto Google Cloud associado à chave.

---

### 4. **Lovable AI Gateway** - Para modelos via gateway Lovable

**Onde obter:**
- **Lovable**: https://lovable.dev (precisa de conta/convite)

**Como configurar:**
```env
LOVABLE_API_KEY=sua-chave-aqui
```

---

### 5. **Z.ai / GLM** - Para modelos Z.ai

**Onde obter:**
- **Z.ai**: https://z.ai

**Como configurar:**
```env
ZAI_API_KEY=sua-chave-aqui
VITE_ZAI_API_KEY=sua-chave-aqui
```

---

### 6. **Zen (OpenCode)** - Para modelo big-pickle gratuito

**Onde obter:**
- **OpenCode**: https://opencode.ai

**Como configurar:**
```env
ZEN_API_KEY=sua-chave-aqui
VITE_ZEN_API_KEY=sua-chave-aqui
```

---

### 7. **FCC (Free Claude Code)** - Para Claude local via ngrok

**Como configurar:**
```env
FCC_BASE_URL=https://seu-ngrok-url.ngrok-free.dev
FCC_AUTH_TOKEN=seu-token
FCC_MODEL=claude-3-5-sonnet-20241022
FCC_ENABLED=true
```

---

## 📋 Resumo das Mudanças Feitas

### 1. **Bug Corrigido - Document Builder**
- **Arquivo**: `supabase/functions/document-builder/index.ts` (linha 54)
- **Problema**: `history.slice(-15).map((m) => ({ role: m.content }))` - faltava `m.role`
- **Correção**: `history.slice(-15).map((m) => ({ role: m.role, content: m.content }))`

### 2. **Emergent como Provider Preferido**

| Função | Arquivo | Mudança |
|--------|---------|---------|
| **Gerador de Documentos** | `document-builder/index.ts` | Adicionado `preferProvider: "emergent"` |
| **Gerar Capa/Criativos** | `generate-cover-image/index.ts` | Alterado para `preferProvider: "emergent"` (padrão) |
| **Fusão de Imagens** | `fuse-images/index.ts` | Adicionado `preferProvider: "emergent"` no `generateWithNanoBanana` |
| **Chat IA Pago** | `chat-ai/index.ts` | Adicionado `preferProvider: "emergent"` em todas as chamadas `chatCompletion` |

### 3. **Benefícios das Mudanças**
- ⚡ **Mais rápido**: Evita cadeia de fallback (FCC → Emergent → Ollama → Lovable → Gemini)
- 💰 **Usa créditos Emergent**: Que já estão configurados
- 🎯 **Mais confiável**: Emergent tem modelos Gemini Nano Banana via Vertex AI
- 🖼️ **Imagens**: Emergent suporta geração e edição multimodal

---

## 🚀 Próximos Passos

1. **Deploy das Edge Functions** no Supabase:
   ```bash
   supabase functions deploy document-builder
   supabase functions deploy generate-cover-image
   supabase functions deploy fuse-images
   supabase functions deploy chat-ai
   supabase functions deploy multi-model-chat
   ```

2. **Adicionar chaves faltando** no painel do Supabase (Settings → Edge Functions → Environment Variables):
   - `NVIDIA_NIM_API_KEY` (para Nemotron)
   - `OPENAI_API_KEY` (para gpt-image-1 e modelos OpenAI)
   - `GEMINI_API_KEY` (para Nano Banana direto - opcional)
   - `LOVABLE_API_KEY` (opcional)
   - `ZEN_API_KEY` (opcional)

3. **Testar**:
   - Gerador de documentos → deve responder em < 10s
   - Geração de capa → deve usar Emergent
   - Fusão de imagens → deve usar Emergent
   - Chat modelos pagos → deve usar Emergent