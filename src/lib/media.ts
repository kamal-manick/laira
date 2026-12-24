import type { Attachment } from '../types'

export const MAX_AUDIO_SECONDS = 30
const SAMPLE_RATE = 16_000
const MAX_IMAGE_SIDE = 1024

/** Downscales an image so prompts and saved chats stay small. */
export async function imageToAttachment(file: File): Promise<Attachment> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return { id: crypto.randomUUID(), kind: 'image', name: file.name, data: canvas.toDataURL('image/jpeg', 0.9) }
}

/** Converts any audio the browser can decode into a 16 kHz mono WAV, trimmed to the limit. */
export async function audioToAttachment(blob: Blob, name: string): Promise<Attachment> {
  const context = new AudioContext()
  try {
    const decoded = await context.decodeAudioData(await blob.arrayBuffer())
    const seconds = Math.min(decoded.duration, MAX_AUDIO_SECONDS)
    const offline = new OfflineAudioContext(1, Math.max(1, Math.floor(seconds * SAMPLE_RATE)), SAMPLE_RATE)
    const source = offline.createBufferSource()
    source.buffer = decoded
    source.connect(offline.destination)
    source.start()
    const samples = (await offline.startRendering()).getChannelData(0)
    return { id: crypto.randomUUID(), kind: 'audio', name, data: encodeWav(samples) }
  } finally {
    void context.close()
  }
}

function encodeWav(samples: Float32Array): string {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (offset: number, s: string) => [...s].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true))

  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

/** Voices installed on the machine only, so no text leaves the device. */
export const localVoices = () =>
  'speechSynthesis' in window ? speechSynthesis.getVoices().filter((v) => v.localService) : []

export function speak(markdown: string, voiceURI: string, onEnd: () => void) {
  const voices = localVoices()
  const voice = voices.find((v) => v.voiceURI === voiceURI) ?? voices.find((v) => v.default) ?? voices[0]
  if (!voice) return false
  const plain = markdown.replace(/```[\s\S]*?```/g, ' code block. ').replace(/[*_`#>|]/g, '')
  const utterance = new SpeechSynthesisUtterance(plain)
  utterance.voice = voice
  utterance.lang = voice.lang
  utterance.onend = utterance.onerror = onEnd
  speechSynthesis.cancel()
  speechSynthesis.speak(utterance)
  return true
}

export const stopSpeaking = () => {
  if ('speechSynthesis' in window) speechSynthesis.cancel()
}
