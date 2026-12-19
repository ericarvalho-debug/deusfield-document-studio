#!/bin/bash
# Run this after: supabase login && supabase link --project-ref uzzbgjwpfxokagrvmdoa

echo "Setting Edge Function secrets for chat-ai and multi-model-chat..."

# For multi-model-chat (recommended - better implementation)
supabase secrets set EMERGENT_API_KEY="your-emergent-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set EMERGENT_LLM_KEY="your-emergent-llm-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set OPENROUTER_API_KEY="your-openrouter-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set NVIDIA_NIM_API_KEY="your-nvidia-nim-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set FCC_BASE_URL="https://fcc-server.onrender.com" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set FCC_AUTH_TOKEN="freecc" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set FCC_MODEL="claude-3-5-sonnet-20241022" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set ZEN_API_KEY="your-zen-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set GEMINI_API_KEY="your-gemini-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa

# For chat-ai (legacy - if still needed)
supabase secrets set LOVABLE_API_KEY="your-lovable-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set EMERGENT_API_KEY="your-emergent-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set ELEVENLABS_API_KEY="your-elevenlabs-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set ELEVENLABS_VOICE_ID="EXAVITQu4vr4xnSDxMaL" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set OPENROUTER_API_KEY="your-openrouter-api-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set SUPABASE_SERVICE_ROLE_KEY="your-service-role-key-here" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set FCC_BASE_URL="https://fcc-server.onrender.com" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set FCC_AUTH_TOKEN="freecc" --project-ref uzzbgjwpfxokagrvmdoa
supabase secrets set FCC_MODEL="claude-sonnet-4-5" --project-ref uzzbgjwpfxokagrvmdoa

echo "Done! Deploy functions with: supabase functions deploy chat-ai multi-model-chat --project-ref uzzbgjwpfxokagrvmdoa"