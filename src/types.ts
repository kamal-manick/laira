export type Theme = 'system' | 'light' | 'dark'

export interface Attachment {
  id: string
  kind: 'image' | 'audio'
  name: string
  /** image: data URL. audio: base64 16 kHz mono WAV (no data: prefix). */
  data: string
}

export interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  attachments?: Attachment[]
  model?: string
  note?: string
}

export interface Chat {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messages: Message[]
}

export interface Settings {
  theme: Theme
  systemPrompt: string
  /** Max reply tokens, per model id. */
  maxTokens: Record<string, number>
  lastModel: string
  voiceURI: string
  autoSpeak: boolean
}
