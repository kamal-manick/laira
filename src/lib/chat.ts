import type { ChatCompletionContentPart, ChatCompletionMessageParam } from '@mlc-ai/web-llm'
import type { Message } from '../types'
import type { ModelInfo } from './models'

/** Splits reasoning models' <think>…</think> block from the answer. */
export function splitThinking(text: string) {
  const match = text.match(/^\s*<think>([\s\S]*?)(<\/think>|$)/)
  if (!match) return { thinking: '', answer: text }
  return { thinking: match[1].trim(), answer: text.slice(match[0].length).trimStart() }
}

/** Converts saved messages into the request format, dropping inputs the model can't read. */
export function toRequest(history: Message[], systemPrompt: string, model: ModelInfo) {
  const result: ChatCompletionMessageParam[] = []
  if (systemPrompt.trim()) result.push({ role: 'system', content: systemPrompt.trim() })

  for (const m of history) {
    if (m.role === 'assistant') {
      const content = splitThinking(m.text).answer
      if (content) result.push({ role: 'assistant', content })
      continue
    }
    const usable = (m.attachments ?? []).filter((a) => (a.kind === 'image' ? model.vision : model.audio))
    if (!usable.length) {
      result.push({ role: 'user', content: m.text || '(attachment not supported by this model)' })
      continue
    }
    const parts: ChatCompletionContentPart[] = usable.map((a) =>
      a.kind === 'image'
        ? { type: 'image_url', image_url: { url: a.data } }
        : { type: 'input_audio', input_audio: { data: a.data, format: 'wav' } },
    )
    const fallback = usable.some((a) => a.kind === 'audio') ? 'Respond to this audio.' : 'Describe this image.'
    parts.push({ type: 'text', text: m.text || fallback })
    result.push({ role: 'user', content: parts })
  }
  return result
}
