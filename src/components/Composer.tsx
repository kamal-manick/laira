import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUp, AudioLines, Mic, Paperclip, Square, X } from 'lucide-react'
import { audioToAttachment, imageToAttachment, MAX_AUDIO_SECONDS } from '../lib/media'
import type { ModelInfo } from '../lib/models'
import type { Attachment } from '../types'

interface Props {
  model?: ModelInfo
  ready: boolean
  generating: boolean
  picker: ReactNode
  onSend: (text: string, attachments: Attachment[]) => void
  onStop: () => void
}

export default function Composer({ model, ready, generating, picker, onSend, onStop }: Props) {
  const [text, setText] = useState('')
  const [files, setFiles] = useState<Attachment[]>([])
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const areaRef = useRef<HTMLTextAreaElement>(null)

  const accept = [model?.vision && 'image/*', model?.audio && 'audio/*'].filter(Boolean).join(',')
  const usable = files.filter((f) => (f.kind === 'image' ? model?.vision : model?.audio))
  const canSend = ready && !generating && !recording && (text.trim() !== '' || usable.length > 0)

  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    area.style.height = 'auto'
    area.style.height = `${Math.min(area.scrollHeight, 200)}px`
  }, [text])

  useEffect(() => () => recorderRef.current?.stop(), [])

  const addFiles = async (list: Iterable<File>) => {
    setError('')
    for (const file of list) {
      try {
        if (file.type.startsWith('image/') && model?.vision) {
          const a = await imageToAttachment(file)
          setFiles((prev) => [...prev, a])
        } else if (file.type.startsWith('audio/') && model?.audio) {
          const a = await audioToAttachment(file, file.name)
          setFiles((prev) => [...prev, a])
        } else {
          setError(`The current model can't read "${file.name}".`)
        }
      } catch {
        setError(`Couldn't open "${file.name}".`)
      }
    }
  }

  const toggleRecording = async () => {
    if (recording) return recorderRef.current?.stop()
    setError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      const timer = window.setTimeout(() => recorder.stop(), MAX_AUDIO_SECONDS * 1000)
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = async () => {
        window.clearTimeout(timer)
        stream.getTracks().forEach((t) => t.stop())
        setRecording(false)
        try {
          const a = await audioToAttachment(new Blob(chunks, { type: recorder.mimeType }), 'Voice message')
          setFiles((prev) => [...prev, a])
        } catch {
          setError("Couldn't process the recording.")
        }
      }
      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
    } catch (err) {
      setError(`Microphone unavailable: ${String(err)}`)
    }
  }

  const send = () => {
    if (!canSend) return
    onSend(text.trim(), usable)
    setText('')
    setFiles([])
    setError('')
  }

  return (
    <div
      className="composer"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        void addFiles(e.dataTransfer.files)
      }}
    >
      {files.length > 0 && (
        <div className="attachments">
          {files.map((f) => (
            <div key={f.id} className={`attachment ${usable.includes(f) ? '' : 'unusable'}`}>
              {f.kind === 'image' ? <img src={f.data} alt={f.name} /> : <><AudioLines size={16} /> {f.name}</>}
              <button type="button" onClick={() => setFiles(files.filter((x) => x.id !== f.id))} aria-label="Remove">
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      <textarea
        ref={areaRef}
        rows={1}
        value={text}
        placeholder={ready ? 'Ask anything…' : 'Select a model to start…'}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          if (e.clipboardData.files.length) {
            e.preventDefault()
            void addFiles(e.clipboardData.files)
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            send()
          }
        }}
      />
      <div className="composer-bar">
        {picker}
        <span className="spacer" />
        <input
          ref={fileRef}
          type="file"
          hidden
          multiple
          accept={accept}
          onChange={(e) => {
            void addFiles(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
        <button
          type="button"
          className="icon"
          disabled={!accept}
          title={accept ? 'Attach files' : 'Load a vision or audio model to attach files'}
          onClick={() => fileRef.current?.click()}
        >
          <Paperclip size={18} />
        </button>
        <button
          type="button"
          className={`icon ${recording ? 'recording' : ''}`}
          disabled={!model?.audio && !recording}
          title={recording ? 'Stop recording' : model?.audio ? `Record (max ${MAX_AUDIO_SECONDS}s)` : 'Voice input needs an audio model (Gemma 4)'}
          onClick={toggleRecording}
        >
          <Mic size={18} />
        </button>
        {generating ? (
          <button type="button" className="icon primary" onClick={onStop} title="Stop">
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button type="button" className="icon primary" onClick={send} disabled={!canSend} title="Send">
            <ArrowUp size={18} />
          </button>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
