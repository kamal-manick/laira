import { useEffect, useRef, useState } from 'react'
import { AudioLines, Check, Copy, RotateCcw, Square, Volume2 } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { splitThinking } from '../lib/chat'
import type { Message } from '../types'

interface Props {
  messages: Message[]
  generating: boolean
  speakingId: string
  onSpeak: (message: Message) => void
  onRegenerate?: () => void
}

export default function MessageList({ messages, generating, speakingId, onSpeak, onRegenerate }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const pinned = useRef(true) // follow the stream unless the user scrolls up
  const [copied, setCopied] = useState('')

  useEffect(() => {
    const box = boxRef.current
    if (box && (pinned.current || messages.at(-2)?.role === 'user')) box.scrollTop = box.scrollHeight
  }, [messages])

  const copy = async (m: Message) => {
    await navigator.clipboard.writeText(splitThinking(m.text).answer)
    setCopied(m.id)
    window.setTimeout(() => setCopied(''), 1500)
  }

  return (
    <div
      className="messages"
      ref={boxRef}
      onScroll={(e) => {
        const el = e.currentTarget
        pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
      }}
    >
      {messages.map((m, i) => {
        const last = i === messages.length - 1
        const busy = generating && last && m.role === 'assistant'
        const { thinking, answer } = splitThinking(m.text)
        return (
          <article key={m.id} className={`message ${m.role}`}>
            {m.attachments?.map((a) =>
              a.kind === 'image' ? (
                <img key={a.id} src={a.data} alt={a.name} />
              ) : (
                <audio key={a.id} controls src={`data:audio/wav;base64,${a.data}`} aria-label={a.name}>
                  <AudioLines />
                </audio>
              ),
            )}
            {m.role === 'user' ? (
              m.text && <div className="bubble">{m.text}</div>
            ) : (
              <>
                {thinking && (
                  <details className="thinking">
                    <summary>Reasoning</summary>
                    <p>{thinking}</p>
                  </details>
                )}
                <div className="markdown">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
                      // Never fetch remote images that a model writes into its reply.
                      img: ({ alt }) => <span>[{alt}]</span>,
                    }}
                  >
                    {answer}
                  </ReactMarkdown>
                </div>
                {busy && !m.text && <div className="typing">Thinking…</div>}
                {m.note && <p className="note">{m.note}</p>}
                {!busy && (
                  <div className="actions">
                    <button onClick={() => void copy(m)} title="Copy">
                      {copied === m.id ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    <button onClick={() => onSpeak(m)} title={speakingId === m.id ? 'Stop' : 'Read aloud'}>
                      {speakingId === m.id ? <Square size={14} /> : <Volume2 size={14} />}
                    </button>
                    {last && onRegenerate && (
                      <button onClick={onRegenerate} title="Regenerate">
                        <RotateCcw size={14} />
                      </button>
                    )}
                    <small>{m.model?.replace(/-MLC.*$/, '')}</small>
                  </div>
                )}
              </>
            )}
          </article>
        )
      })}
    </div>
  )
}
