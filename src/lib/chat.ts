import type { ChatCompletionContentPart, ChatCompletionMessageParam } from '@mlc-ai/web-llm'
import type { Message } from '../types'
import type { ModelInfo } from './models'

// Reasoning markers: <think> (Qwen, DeepSeek), [THINK] (Mistral), thought channel (Gemma).
const THINK_BLOCK = /^\s*(?:<think>|\[THINK\]|<\|channel>thought)([\s\S]*?)(?:<\/think>|\[\/THINK\]|<channel\|>|$)/
// Some chat templates put the opening tag in the prompt, so only the closing tag comes back.
const CLOSING_ONLY = /^([\s\S]*?)(?:<\/think>|\[\/THINK\])/
const REASONING_MODEL = /reasoning|deepseek-r1|qwen3/i

/** Splits a reply into the model's reasoning and its answer. */
export function splitThinking(text: string, modelId = '') {
  const match = text.match(THINK_BLOCK) ?? (REASONING_MODEL.test(modelId) ? text.match(CLOSING_ONLY) : null)
  if (!match) return { thinking: '', answer: text }
  return { thinking: match[1].trim(), answer: text.slice(match[0].length).trimStart() }
}

/** A custom system message replaces Mistral's reasoning instructions, so ask for the traces again. */
function withReasoningHint(systemPrompt: string, modelId: string) {
  const prompt = systemPrompt.trim()
  if (!/^Ministral.*Reasoning/.test(modelId)) return prompt
  const hint =
    'Before answering, reason step by step between [THINK] and [/THINK]. Then write the final answer after [/THINK].'
  return prompt ? `${prompt}\n\n${hint}` : hint
}

/** Converts saved messages into the request format, dropping inputs the model can't read. */
export function toRequest(history: Message[], systemPrompt: string, model: ModelInfo) {
  const result: ChatCompletionMessageParam[] = []
  const system = withReasoningHint(systemPrompt, model.id)
  if (system) result.push({ role: 'system', content: system })

  for (const m of history) {
    if (m.role === 'assistant') {
      const content = splitThinking(m.text, m.model).answer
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

// Allowances for what the tokenizer can't measure from the message text.
const TEMPLATE_TOKENS = 10 // role markers around each message
const AUDIO_TOKENS_PER_SECOND = 25
const imageTokens = (modelId: string) => (modelId.startsWith('Phi-') ? 2000 : 300)

/** Room to keep free for the reply when history has to be trimmed. */
export function replyReserve(maxTokens: number, contextSize: number) {
  const unlimited = maxTokens <= 0 || maxTokens >= contextSize
  return unlimited ? Math.min(1024, Math.floor(contextSize / 4)) : maxTokens
}

/**
 * Drops the oldest turns until the prompt leaves `reserve` tokens free in the context window.
 * The system message and the newest user message are always kept.
 */
export async function fitToContext(
  history: Message[],
  systemPrompt: string,
  model: ModelInfo,
  reserve: number,
  countTokens: (text: string) => Promise<number>,
) {
  const cost = async (request: ChatCompletionMessageParam[]) => {
    let total = 0
    for (const { content } of request) {
      total += TEMPLATE_TOKENS
      if (typeof content === 'string') total += await countTokens(content)
      else {
        for (const part of content ?? []) {
          if (part.type === 'text') total += await countTokens(part.text)
          else if (part.type === 'image_url') total += imageTokens(model.id)
          // Base64 16 kHz 16-bit mono WAV: 32,000 bytes per second.
          else total += Math.ceil(((part.input_audio.data.length * 0.75) / 32_000) * AUDIO_TOKENS_PER_SECOND)
        }
      }
    }
    return total
  }

  const costs: number[] = []
  for (const m of history) costs.push(await cost(toRequest([m], '', model)))
  // TEMPLATE_TOKENS once more for the header that opens the reply.
  let total = (await cost(toRequest([], systemPrompt, model))) + TEMPLATE_TOKENS + costs.reduce((a, b) => a + b, 0)

  let start = 0
  while (total + reserve > model.contextSize) {
    const next = history.findIndex((m, i) => i > start && m.role === 'user')
    if (next < 0) break
    total -= costs.slice(start, next).reduce((a, b) => a + b, 0)
    start = next
  }
  return history.slice(start)
}
