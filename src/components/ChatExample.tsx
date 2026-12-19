import { useState } from 'react'
import { useChat } from '../hooks/useChat'

export function ChatExample() {
  const { messages, isLoading, error, sendMessage, sendMessageStream, clearMessages } = useChat()
  const [input, setInput] = useState('')
  const [useStream, setUseStream] = useState(true)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading) return

    const text = input
    setInput('')

    try {
      if (useStream) {
        await sendMessageStream(text)
      } else {
        await sendMessage(text)
      }
    } catch {
      // Error handled by hook
    }
  }

  return (
    <div style={{ maxWidth: '800px', margin: '0 auto', padding: '20px', fontFamily: 'system-ui' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2>Chat com IA (Render Backend)</h2>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px' }}>
          <input
            type="checkbox"
            checked={useStream}
            onChange={e => setUseStream(e.target.checked)}
          />
          Streaming (token por token)
        </label>
      </div>

      {error && (
        <div style={{
          padding: '12px',
          background: '#fee',
          border: '1px solid #fcc',
          borderRadius: '8px',
          marginBottom: '16px',
          color: '#c00'
        }}>
          ⚠️ {error}
        </div>
      )}

      <div style={{
        height: '400px',
        overflowY: 'auto',
        border: '1px solid #ddd',
        borderRadius: '8px',
        padding: '16px',
        marginBottom: '16px',
        background: '#fafafa'
      }}>
        {messages.length === 0 && (
          <div style={{ color: '#999', textAlign: 'center', marginTop: '100px' }}>
            Digite uma mensagem para começar...
          </div>
        )}
        {messages.map((msg, i) => (
          <div key={i} style={{ marginBottom: '16px', display: 'flex', gap: '12px' }}>
            <div style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
              fontWeight: 'bold',
              background: msg.role === 'user' ? '#3b82f6' : '#10b981',
              color: 'white',
              flexShrink: 0
            }}>
              {msg.role === 'user' ? '👤' : '🤖'}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: '600', marginBottom: '4px', textTransform: 'capitalize' }}>
                {msg.role}
              </div>
              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                {msg.content}
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div style={{ display: 'flex', gap: '12px' }}>
            <div style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '12px',
              fontWeight: 'bold',
              background: '#10b981',
              color: 'white',
              flexShrink: 0
            }}>🤖</div>
            <div style={{
              background: '#e5e7eb',
              padding: '8px 16px',
              borderRadius: '16px',
              animation: 'pulse 1.5s infinite'
            }}>
              <span style={{ display: 'inline-block' }}>▌</span>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Digite sua mensagem..."
          disabled={isLoading}
          style={{
            flex: 1,
            padding: '12px 16px',
            border: '1px solid #ddd',
            borderRadius: '8px',
            fontSize: '16px'
          }}
        />
        <button
          type="submit"
          disabled={!input.trim() || isLoading}
          style={{
            padding: '12px 24px',
            background: isLoading || !input.trim() ? '#9ca3af' : '#3b82f6',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            fontSize: '16px',
            fontWeight: '600',
            cursor: isLoading || !input.trim() ? 'not-allowed' : 'pointer'
          }}
        >
          {isLoading ? 'Enviando...' : 'Enviar'}
        </button>
        <button
          type="button"
          onClick={clearMessages}
          style={{
            padding: '12px 16px',
            background: 'transparent',
            color: '#6b7280',
            border: '1px solid #ddd',
            borderRadius: '8px',
            fontSize: '14px',
            cursor: 'pointer'
          }}
        >
          Limpar
        </button>
      </form>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  )
}