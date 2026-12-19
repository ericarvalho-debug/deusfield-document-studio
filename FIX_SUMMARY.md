# Correção do Juiz Virtual e Provedor Claude FCC

## Problema Identificado

O **Juiz Virtual** (edge function `judge-ai`) e o **provedor Claude FCC** não estavam funcionando porque:

1. **FCC_BASE_URL não configurado** - No `render.yaml`, a variável estava vazia (`value: ""`) e `FCC_ENABLED: "false"`
2. **Secrets do Supabase não configurados** - As Edge Functions precisam de API keys configuradas no dashboard do Supabase
3. **Plano Free da Render** - Limite de 2 Web Services (já usados: frontend + backend), não dá para subir servidor FCC separado

## Correções Aplicadas

### 1. `render.yaml` - Atualizado
- Comentários claros sobre limitação do plano Free
- `FCC_BASE_URL` mantido vazio com `sync: false` (configure no dashboard se tiver servidor FCC externo)
- `FCC_ENABLED: "false"` mantido

### 2. `supabase/functions/judge-ai/index.ts` - Melhorado
- **Nova lógica de fallback mais robusta:**
  - Para **chat**: Tenta **Emergent primeiro** (não-streaming, mais confiável) → Zen streaming → FCC streaming
  - Para **caso completo**: Zen streaming → FCC streaming → fallback não-streaming
  - Verifica se `FCC_BASE_URL` e `ZEN_API_KEY` estão configurados antes de tentar
  - Logs detalhados para debug

### 3. Edge Functions Deployadas
- `judge-ai` ✅
- `chat-ai` ✅  
- `training-ai` ✅
- `fcc-proxy` ✅

## Configuração Necessária no Supabase Dashboard

**Acesse:** https://supabase.com/dashboard/project/uzzbgjwpfxokagrvmdoa/settings/functions

### Secrets Obrigatórios (Edge Functions):

| Secret | Obrigatório? | Descrição |
|--------|-------------|-----------|
| `EMERGENT_API_KEY` | **SIM** | Provedor primário (recomendado) |
| `GEMINI_API_KEY` | **SIM** | Fallback direto Google Gemini |
| `OPENROUTER_API_KEY` | Não | Fallback adicional OpenRouter |
| `ZEN_API_KEY` | Não | Para streaming Zen no judge-ai |
| `LOVABLE_API_KEY` | Não | Fallback adicional Lovable |
| `OLLAMA_URL` | Não | Apenas desenvolvimento local |
| `OLLAMA_API_KEY` | Não | Se Ollama precisar auth |
| `FCC_BASE_URL` | Não | Se tiver servidor FCC externo |
| `FCC_AUTH_TOKEN` | Não | Token do servidor FCC |
| `FCC_MODEL` | Não | Modelo FCC (default: claude-sonnet-4-5) |
| `EMERGENT_ENABLED` | Não | `"true"` para forçar Emergent como primário |
| `ELEVENLABS_API_KEY` | Não | Para áudio no chat-ai |
| `ELEVENLABS_VOICE_ID` | Não | Default: EXAVITQu4vr4xnSDxMaL |

### Como Configurar:
1. Acesse o link acima
2. Clique em **"Add new secret"** para cada variável
3. Nome = nome da variável (ex: `EMERGENT_API_KEY`)
4. Valor = sua chave API
5. Clique em **Save**

## Ordem de Fallback (após configuração)

### judge-ai (chat):
1. **Emergent** (via `chatCompletion` - não-streaming, confiável)
2. **Zen streaming** (se `ZEN_API_KEY` configurada)
3. **FCC streaming** (se `FCC_BASE_URL` configurada)
4. **Fallback não-streaming**: Emergent → Zen → Gemini

### judge-ai (caso completo/sentença):
1. **Zen streaming** (se `ZEN_API_KEY` configurada)
2. **FCC streaming** (se `FCC_BASE_URL` configurada)
3. **Fallback não-streaming**: Emergent → Zen → Gemini

### chat-ai / training-ai (via `_shared/llm.ts`):
1. **FCC** (se `FCC_BASE_URL` configurada)
2. **Emergent** (se `EMERGENT_ENABLED=true` ou `allowEmergent=true`)
3. **Ollama** (se `OLLAMA_URL` configurada)
4. **Lovable** (se `LOVABLE_API_KEY` configurada)
5. **Gemini direto** (se `GEMINI_API_KEY` configurada)

## Para Habilitar FCC em Produção

Como o plano Free da Render não permite 3º Web Service, você tem duas opções:

### Opção A: Servidor FCC Externo (Recomendado)
1. Deploy do FCC em outro provedor (Railway, Fly.io, VPS, etc.)
2. Configure no Supabase:
   - `FCC_BASE_URL=https://seu-fcc.exemplo.com`
   - `FCC_AUTH_TOKEN=seu-token`
   - `FCC_MODEL=claude-sonnet-4-5`
3. No Render dashboard: `FCC_ENABLED=true`

### Opção B: Usar Emergent/Gemini como Primário (Atual)
- Configure `EMERGENT_API_KEY` e `GEMINI_API_KEY` no Supabase
- O fallback já funciona automaticamente
- Mais simples, sem custo extra de servidor

## Testar Após Configuração

```bash
# Testar judge-ai
curl -X POST https://uzzbgjwpfxokagrvmdoa.supabase.co/functions/v1/judge-ai \
  -H "Authorization: Bearer SUA_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Teste"}],"model":"claude-fcc"}'

# Testar chat-ai
curl -X POST https://uzzbgjwpfxokagrvmdoa.supabase.co/functions/v1/chat-ai \
  -H "Authorization: Bearer SUA_ANON_KEY" \
  -H "Content-Type: application/json" \
  -d '{"message":"Olá","session_id":"teste"}'
```

## Próximos Passos

1. ✅ Código corrigido e deployado
2. ⏳ **Configure os secrets no Supabase Dashboard** (obrigatório)
3. ⏳ Teste o Juiz Virtual em https://deusfieloficial.onrender.com/app/juiz-virtual
4. ⏳ Teste o Chat IA em https://deusfieloficial.onrender.com/app/chat-ia
5. Opcional: Configure servidor FCC externo se quiser usar Claude FCC