import { useState, useCallback } from 'react'
import { chatCompletion, chatCompletionStream, ChatMessage } from '../services/api'

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const sendMessage = useCallback(async (content: string, model?: string) => {
    if (!content.trim()) return

    const userMessage: ChatMessage = { role: 'user', content }
    setMessages(prev => [...prev, userMessage])
    setIsLoading(true)
    setError(null)

    try {
      const response = await chatCompletion([...messages, userMessage], model)
      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: response.choices[0].message.content
      }
      setMessages(prev => [...prev, assistantMessage])
      return assistantMessage.content
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Erro desconhecido'
      setError(errMsg)
      throw e
    } finally {
      setIsLoading(false)
    }
  }, [messages])

  const sendMessageStream = useCallback(async (content: string, model?: string) => {
    if (!content.trim()) return

    const userMessage: ChatMessage = { role: 'user', content }
    setMessages(prev => [...prev, userMessage])
    setIsLoading(true)
    setError(null)

    let fullContent = ''

    try {
      for await (const token of chatCompletionStream([...messages, userMessage], model)) {
        fullContent += token
        setMessages(prev => {
          const last = prev[prev.length - 1]
          if (last && last.role === 'assistant') {
            return [...prev.slice(0, -1), { ...last, content: fullContent }]
          }
          return [...prev, { role: 'assistant', content: fullContent }]
        })
      }
      return fullContent
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : 'Erro desconhecido'
      setError(errMsg)
      throw e
    } finally {
      setIsLoading(false)
    }
  }, [messages])

  const clearMessages = useCallback(() => {
    setMessages([])
    setError(null)
  }, [])

  return {
    messages,
    isLoading,
    error,
    sendMessage,
    sendMessageStream,
    clearMessages
  }
}