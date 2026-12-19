#!/bin/bash
# Script para configurar secrets das Edge Functions no Supabase
# Execute: chmod +x setup-supabase-secrets.sh && ./setup-supabase-secrets.sh

PROJECT_REF="uzzbgjwpfxokagrvmdoa"

echo "=== Configurando Secrets do Supabase Edge Functions ==="
echo "Projeto: $PROJECT_REF"
echo ""

# Verificar se supabase CLI está logado
supabase projects list > /dev/null 2>&1 || {
    echo "❌ Supabase CLI não está logado. Execute: supabase login"
    exit 1
}

echo "📝 Configure as seguintes variáveis de ambiente no Supabase Dashboard:"
echo "   https://supabase.com/dashboard/project/$PROJECT_REF/settings/functions"
echo ""
echo "Secrets necessários (Edge Functions):"
echo "  - EMERGENT_API_KEY        (obrigatório - provedor primário)"
echo "  - GEMINI_API_KEY          (obrigatório - fallback direto)"
echo "  - OPENROUTER_API_KEY      (opcional - fallback adicional)"
echo "  - ZEN_API_KEY             (opcional - para judge-ai streaming)"
echo "  - LOVABLE_API_KEY         (opcional - fallback adicional)"
echo "  - OLLAMA_URL              (opcional - apenas desenvolvimento local)"
echo "  - OLLAMA_API_KEY          (opcional - se Ollama precisar de auth)"
echo "  - FCC_BASE_URL            (opcional - se tiver servidor FCC externo)"
echo "  - FCC_AUTH_TOKEN          (opcional - token do FCC)"
echo "  - FCC_MODEL               (opcional - modelo do FCC, default: claude-sonnet-4-5)"
echo "  - EMERGENT_ENABLED        (opcional - 'true' para habilitar Emergent como primário)"
echo "  - ELEVENLABS_API_KEY      (opcional - para chat-ai áudio)"
echo "  - ELEVENLABS_VOICE_ID     (opcional - default: EXAVITQu4vr4xnSDxMaL)"
echo ""
echo "=== Instruções ==="
echo "1. Acesse: https://supabase.com/dashboard/project/$PROJECT_REF/settings/functions"
echo "2. Clique em 'Add new secret' para cada variável acima"
echo "3. Após configurar, faça deploy das functions: supabase functions deploy"
echo ""
echo "=== Deploy das Edge Functions ==="
read -p "Deseja fazer deploy das functions agora? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo "Fazendo deploy..."
    supabase functions deploy --project-ref $PROJECT_REF
    echo "✅ Deploy concluído!"
fi